import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import qrcode from 'qrcode-generator';
import { ShieldCheck } from 'lucide-react';
import { confirmTwoFactor, disableTwoFactor, getTwoFactor, newRecoveryCodes, setupTwoFactor, type SegredoDuasEtapas } from '../lib/api';
import { dataHora } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { BotaoCopiar } from './BotaoCopiar';
import { ErroTela, Esqueleto } from './Estados';

const mensagem = (e: unknown) => (e instanceof Error ? e.message : 'Não foi possível concluir. Tente de novo.');

/** O QR desenhado aqui mesmo: o segredo nunca passa por um serviço de fora. Fundo branco nos dois temas, senão a câmera não lê. */
function CodigoQr({ texto }: { texto: string }) {
  const { lado, traco } = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(texto);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    return { lado: n + 8, traco: d };
  }, [texto]);
  return (
    <svg viewBox={`0 0 ${lado} ${lado}`} className="h-48 w-48 shrink-0 rounded-lg" shapeRendering="crispEdges" role="img" aria-label="Código QR para o aplicativo autenticador">
      <rect width={lado} height={lado} fill="#fff" />
      <path d={traco} fill="#000" />
    </svg>
  );
}

export function CampoCodigo({ valor, aoMudar, rotulo = 'Código do aplicativo', autoFocus }: { valor: string; aoMudar: (v: string) => void; rotulo?: string; autoFocus?: boolean }) {
  return (
    <label className="block">
      <span className="rotulo block">{rotulo}</span>
      <input
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        placeholder="000 000"
        autoFocus={autoFocus}
        className="campo num mt-2 w-full text-lg tracking-[0.2em]"
      />
    </label>
  );
}
const seisNumeros = (v: string) => /^\d{6}$/.test(v.replace(/\s/g, ''));

function CodigosDeReserva({ codigos, aoFechar }: { codigos: string[]; aoFechar: () => void }) {
  const [guardei, setGuardei] = useState(false);
  return (
    <div className="space-y-4">
      <p role="status" className="flex items-center gap-2 text-ok">
        <ShieldCheck aria-hidden className="h-5 w-5 shrink-0" /> Confirmação em duas etapas ligada.
      </p>
      <p className="text-paper-100">
        Guarde estes códigos fora do celular. Cada um serve para entrar <strong className="font-medium">uma vez</strong> se o aparelho for perdido ou trocado.
      </p>
      <ul className="cartao num grid grid-cols-2 gap-x-6 gap-y-2 p-4 text-center text-paper-50">
        {codigos.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <BotaoCopiar texto={codigos.join('\n')} rotulo="os códigos de reserva" />
      <label className="flex items-center gap-2.5 text-paper-100">
        <input type="checkbox" checked={guardei} onChange={(e) => setGuardei(e.target.checked)} className="h-4 w-4 accent-tramo-400" />
        Guardei os códigos. Eles não aparecem de novo.
      </label>
      <button type="button" onClick={aoFechar} disabled={!guardei} className="botao-primario w-full">
        Concluir
      </button>
    </div>
  );
}

function Formulario({ aoEnviar, pronto, botao, children, aoVoltar }: { aoEnviar: () => Promise<void>; pronto: boolean; botao: string; children: ReactNode; aoVoltar?: () => void }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!pronto || enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      await aoEnviar();
    } catch (ex) {
      setErro(mensagem(ex));
      setEnviando(false);
    }
  }
  return (
    <form className="space-y-4" onSubmit={(e) => void enviar(e)} noValidate>
      {children}
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        {aoVoltar && (
          <button type="button" onClick={aoVoltar} disabled={enviando} className="botao-discreto">
            Voltar
          </button>
        )}
        <button type="submit" disabled={enviando || !pronto} className={`botao-primario ${aoVoltar ? '' : 'w-full'}`}>
          {enviando ? 'Aguarde…' : botao}
        </button>
      </div>
    </form>
  );
}

function CampoSenha({ valor, aoMudar }: { valor: string; aoMudar: (v: string) => void }) {
  return (
    <label className="block">
      <span className="rotulo block">Sua senha do painel</span>
      <input type="password" value={valor} onChange={(e) => aoMudar(e.target.value)} autoComplete="current-password" className="campo mt-2 w-full" />
    </label>
  );
}

/** Liga, desliga e renova os códigos de reserva da própria pessoa. `aoConcluir` roda quando ela termina de ligar. */
export function DuasEtapas({ aoConcluir }: { aoConcluir: () => void }) {
  const situacao = useAsync((s) => getTwoFactor(s), 'duas-etapas');
  const [segredo, setSegredo] = useState<SegredoDuasEtapas | null>(null);
  const [codigos, setCodigos] = useState<string[] | null>(null);
  const [acao, setAcao] = useState<'desligar' | 'reserva' | null>(null);
  const [senha, setSenha] = useState('');
  const [codigo, setCodigo] = useState('');
  const limpar = () => {
    setSenha('');
    setCodigo('');
    setAcao(null);
  };

  if (codigos) return <CodigosDeReserva codigos={codigos} aoFechar={aoConcluir} />;
  if (situacao.error) return <ErroTela erro={situacao.error} aoTentar={situacao.recarregar} />;
  const s = situacao.data;
  if (!s) return <Esqueleto className="h-40 w-full" />;

  if (segredo)
    return (
      <Formulario
        key="qr"
        botao="Ligar"
        pronto={seisNumeros(codigo)}
        aoVoltar={() => {
          setSegredo(null);
          setCodigo('');
        }}
        aoEnviar={async () => setCodigos((await confirmTwoFactor(codigo)).recovery_codes)}
      >
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          <CodigoQr texto={segredo.uri} />
          <ol className="list-decimal space-y-2.5 pl-5 text-paper-100">
            <li>Abra o aplicativo autenticador (Google Authenticator, Microsoft Authenticator ou outro).</li>
            <li>Toque em adicionar conta e aponte a câmera para este código.</li>
            <li>Digite abaixo os 6 números que aparecerem.</li>
          </ol>
        </div>
        <div className="text-sm text-paper-500">
          <p>A câmera não lê? No aplicativo, escolha digitar a chave:</p>
          <p className="mt-1 flex flex-wrap items-center gap-3">
            <code className="num break-all text-paper-100">{segredo.secret.match(/.{1,4}/g)?.join(' ')}</code>
            <BotaoCopiar texto={segredo.secret} rotulo="a chave" />
          </p>
        </div>
        <CampoCodigo valor={codigo} aoMudar={setCodigo} autoFocus />
      </Formulario>
    );

  if (!s.enabled)
    return (
      <Formulario
        key="senha"
        botao="Continuar"
        pronto={senha !== ''}
        aoEnviar={async () => {
          setSegredo(await setupTwoFactor(senha));
          setSenha('');
        }}
      >
        <p className="text-paper-100">
          Além da senha, o painel passa a pedir um código de 6 números que aparece no seu celular e muda a cada 30 segundos. Assim, só a senha não basta para
          alguém entrar no seu lugar.
        </p>
        <p className="text-sm text-paper-500">É preciso ter um aplicativo autenticador instalado. Eles são gratuitos e funcionam sem internet.</p>
        <CampoSenha valor={senha} aoMudar={setSenha} />
      </Formulario>
    );

  if (acao === 'reserva')
    return (
      <Formulario key="reserva" botao="Gerar códigos" pronto={seisNumeros(codigo)} aoVoltar={limpar} aoEnviar={async () => setCodigos((await newRecoveryCodes(codigo)).recovery_codes)}>
        <p className="text-paper-100">Os códigos de reserva antigos deixam de valer e 8 novos aparecem na tela.</p>
        <CampoCodigo valor={codigo} aoMudar={setCodigo} autoFocus />
      </Formulario>
    );

  if (acao === 'desligar')
    return (
      <Formulario
        key="desligar"
        botao="Desligar"
        pronto={senha !== '' && codigo.trim() !== ''}
        aoVoltar={limpar}
        aoEnviar={async () => {
          await disableTwoFactor(senha, codigo);
          limpar();
          situacao.recarregar();
        }}
      >
        <p className="text-paper-100">O painel volta a pedir só a senha. Para trocar de celular, desligue e ligue de novo no aparelho novo.</p>
        <CampoSenha valor={senha} aoMudar={setSenha} />
        <label className="block">
          <span className="rotulo block">Código do aplicativo ou de reserva</span>
          <input value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="one-time-code" maxLength={12} className="campo num mt-2 w-full" />
        </label>
      </Formulario>
    );

  return (
    <div className="space-y-4">
      <p className="flex items-center gap-2 text-ok">
        <ShieldCheck aria-hidden className="h-5 w-5 shrink-0" /> Ligada desde {dataHora(s.enabled_at)}
      </p>
      <p className={s.recovery_left <= 2 ? 'text-warn' : 'text-paper-100'}>
        {s.recovery_left === 0
          ? 'Não resta nenhum código de reserva. Gere novos antes de precisar.'
          : `${s.recovery_left === 1 ? 'Resta 1 código' : `Restam ${s.recovery_left} códigos`} de reserva para entrar sem o celular.`}
      </p>
      {s.required && <p className="text-sm text-paper-500">O painel exige a confirmação de todos, por isso ela não pode ser desligada aqui.</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => setAcao('reserva')} className="botao-discreto">
          Gerar novos códigos de reserva
        </button>
        {!s.required && (
          <button type="button" onClick={() => setAcao('desligar')} className="botao-discreto">
            Desligar
          </button>
        )}
      </div>
    </div>
  );
}

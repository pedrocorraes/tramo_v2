import { useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useParams } from 'react-router-dom';
import { ArrowLeft, Monitor, RotateCcw, Smartphone } from 'lucide-react';
import {
  ApiError,
  getEmailTemplate,
  previewEmailTemplate,
  putEmailTemplate,
  resetEmailTemplate,
  type ModeloDeEmailCompleto,
  type PreviaDeEmail,
} from '../lib/api';
import { dataHora } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Chip } from '../components/Chip';
import { ErroTela, Esqueleto } from '../components/Estados';

const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base;
};

export default function EmailTemplateEdit() {
  const { kind = '' } = useParams();
  const { data: modelo, error, recarregar } = useAsync((s) => getEmailTemplate(kind, s), `modelo-email:${kind}`);
  useTitulo(modelo?.label ?? 'E-mail');

  if (error) {
    return (
      <>
        <Voltar />
        {error instanceof ApiError && error.code === 'EMAIL-TEMPLATE-NOT-FOUND' ? <h1 className="text-[26px] leading-tight">Esse tipo de e-mail não existe.</h1> : <ErroTela erro={error} aoTentar={recarregar} />}
      </>
    );
  }
  if (!modelo) {
    return (
      <>
        <Voltar />
        <div aria-busy="true" aria-label="Carregando o modelo" className="space-y-4">
          <Esqueleto className="h-9 w-72" />
          <Esqueleto className="h-96 w-full" />
        </div>
      </>
    );
  }
  return <Editor key={modelo.kind} inicial={modelo} />;
}

function Voltar() {
  return (
    <Link to="/emails" className="mb-3 inline-flex items-center gap-2 text-paper-300 hover:text-paper-50">
      <ArrowLeft aria-hidden className="h-4 w-4" /> E-mails da cobrança
    </Link>
  );
}

function Editor({ inicial }: { inicial: ModeloDeEmailCompleto }) {
  const [salvo, setSalvo] = useState(inicial);
  const [assunto, setAssunto] = useState(inicial.subject);
  const [html, setHtml] = useState(inicial.html);
  const [previa, setPrevia] = useState<PreviaDeEmail | null>(null);
  const [largura, setLargura] = useState<'pc' | 'celular'>('pc');
  const [aba, setAba] = useState<'editar' | 'previa'>('editar');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const htmlRef = useRef<HTMLTextAreaElement>(null);
  const assuntoRef = useRef<HTMLInputElement>(null);
  const ultimoCampo = useRef<'assunto' | 'html'>('html');

  const sujo = assunto !== salvo.subject || html !== salvo.html;

  // sair com alteração solta: pergunta (a mesma regra do editor de plano)
  const bloqueio = useBlocker(sujo);
  useEffect(() => {
    if (bloqueio.state !== 'blocked') return;
    if (window.confirm('Há alterações que não foram gravadas. Sair mesmo assim?')) bloqueio.proceed();
    else bloqueio.reset();
  }, [bloqueio]);
  useEffect(() => {
    if (!sujo) return;
    const fn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', fn);
    return () => window.removeEventListener('beforeunload', fn);
  }, [sujo]);

  // a prévia é montada pelo servidor (o mesmo código do envio), meio segundo depois de parar de digitar
  useEffect(() => {
    const ctl = new AbortController();
    const t = window.setTimeout(() => {
      previewEmailTemplate(salvo.kind, { subject: assunto, html }, ctl.signal)
        .then((p) => {
          if (!ctl.signal.aborted) setPrevia(p);
        })
        .catch(() => undefined);
    }, 450);
    return () => {
      window.clearTimeout(t);
      ctl.abort();
    };
  }, [assunto, html, salvo.kind]);

  function inserir(nome: string) {
    const marcador = `{{${nome}}}`;
    if (ultimoCampo.current === 'assunto' && assuntoRef.current) {
      const el = assuntoRef.current;
      const ini = el.selectionStart ?? assunto.length;
      const fim = el.selectionEnd ?? ini;
      setAssunto(assunto.slice(0, ini) + marcador + assunto.slice(fim));
      window.requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(ini + marcador.length, ini + marcador.length);
      });
      return;
    }
    const el = htmlRef.current;
    const ini = el?.selectionStart ?? html.length;
    const fim = el?.selectionEnd ?? ini;
    setHtml(html.slice(0, ini) + marcador + html.slice(fim));
    window.requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(ini + marcador.length, ini + marcador.length);
    });
  }

  async function gravar() {
    setSalvando(true);
    setErro(null);
    setAviso(null);
    try {
      const novo = await putEmailTemplate(salvo.kind, { subject: assunto.trim(), html });
      setSalvo(novo);
      setAssunto(novo.subject);
      setHtml(novo.html);
      setAviso('Modelo gravado. Os próximos e-mails deste tipo já saem com ele.');
    } catch (e) {
      setErro(mensagem(e, 'Não consegui gravar o modelo.'));
    } finally {
      setSalvando(false);
    }
  }

  async function restaurar() {
    if (!window.confirm('Voltar ao modelo de fábrica? O texto que você editou será perdido.')) return;
    setSalvando(true);
    setErro(null);
    setAviso(null);
    try {
      const novo = await resetEmailTemplate(salvo.kind);
      setSalvo(novo);
      setAssunto(novo.subject);
      setHtml(novo.html);
      setAviso('Voltou ao modelo de fábrica.');
    } catch (e) {
      setErro(mensagem(e, 'Não consegui restaurar o modelo.'));
    } finally {
      setSalvando(false);
    }
  }

  const problema = previa?.warning ?? '';

  return (
    <>
      <Voltar />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="rotulo">E-mail da cobrança</p>
          <h1 className="mt-2 text-[26px] leading-tight">{salvo.label}</h1>
          <p className="mt-1 max-w-3xl text-sm text-paper-300">{salvo.sent_when}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {sujo ? <Chip tom="aviso">Não gravado</Chip> : salvo.is_default ? <Chip>De fábrica</Chip> : <Chip tom="marca">Editado</Chip>}
          {sujo && (
            <button type="button" onClick={() => { setAssunto(salvo.subject); setHtml(salvo.html); }} disabled={salvando} className="botao-discreto">
              Desfazer o que mudei
            </button>
          )}
          {!salvo.is_default && !sujo && (
            <button type="button" onClick={() => void restaurar()} disabled={salvando} className="botao-discreto">
              <RotateCcw aria-hidden className="h-4 w-4" /> Voltar ao de fábrica
            </button>
          )}
          <button type="button" onClick={() => void gravar()} disabled={!sujo || salvando || !!problema || assunto.trim() === ''} className="botao-primario">
            {salvando ? 'Gravando…' : 'Gravar modelo'}
          </button>
        </div>
      </header>

      {problema && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {problema}
        </p>
      )}
      {erro && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {erro}
        </p>
      )}
      {aviso && !sujo && (
        <p role="status" className="mt-3 text-sm text-ok">
          {aviso}
        </p>
      )}

      {/* no celular, uma coisa de cada vez */}
      <div role="tablist" aria-label="Editar ou ver a prévia" className="mt-6 inline-flex rounded-lg border border-ink-700 p-1 lg:hidden">
        {(['editar', 'previa'] as const).map((a) => (
          <button key={a} type="button" role="tab" aria-selected={aba === a} onClick={() => setAba(a)} className={`rounded-md px-4 py-2 font-medium ${aba === a ? 'bg-ink-800 text-paper-50' : 'text-paper-300'}`}>
            {a === 'editar' ? 'Editar' : 'Prévia'}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className={aba === 'editar' ? '' : 'hidden lg:block'} aria-label="Edição">
          <label htmlFor="email-assunto" className="rotulo block">
            Assunto
          </label>
          <input
            id="email-assunto"
            ref={assuntoRef}
            value={assunto}
            onChange={(e) => setAssunto(e.target.value)}
            onFocus={() => (ultimoCampo.current = 'assunto')}
            maxLength={200}
            className="campo mt-2 w-full"
          />

          <p className="rotulo mt-4">Variáveis deste e-mail</p>
          <p className="mt-1 text-sm text-paper-500">Clique para inserir onde o cursor está. Passe o mouse para ver o que é cada uma.</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {salvo.variables.map((v) => (
              <li key={v.name}>
                <button type="button" onClick={() => inserir(v.name)} title={v.label} className="rounded-md border border-ink-600 bg-ink-900 px-2 py-1 text-left text-xs text-paper-100 transition-colors hover:border-tramo-400 hover:text-tramo-300">
                  <span className="num">{`{{${v.name}}}`}</span>
                  <span className="sr-only">: {v.label}</span>
                </button>
              </li>
            ))}
          </ul>

          <label htmlFor="email-html" className="rotulo mt-4 block">
            Corpo (HTML)
          </label>
          <textarea
            id="email-html"
            ref={htmlRef}
            value={html}
            onChange={(e) => setHtml(e.target.value)}
            onFocus={() => (ultimoCampo.current = 'html')}
            spellCheck={false}
            wrap="off"
            className="campo num mt-2 h-[calc(100vh-540px)] min-h-[200px] w-full resize-y overflow-auto whitespace-pre text-[13px] leading-relaxed"
          />
          <details className="mt-1 text-sm text-paper-500">
            <summary className="cursor-pointer text-tramo-300">Regras do HTML e trechos condicionais</summary>
            <p className="mt-1">Use estilos na própria tag (style="…"): os programas de e-mail ignoram o resto. Script, iframe e formulário não são aceitos.</p>
            <p className="mt-1">
              Para mostrar um trecho só quando a variável tem valor: <span className="num text-paper-300">{'{{#if valor}}…{{/if}}'}</span>. Um bloco não entra dentro de outro.
            </p>
          </details>
          {salvo.updated_by && <p className="mt-2 text-sm text-paper-500">Última edição por {salvo.updated_by} em {dataHora(salvo.updated_at)}</p>}

        </section>

        <section className={`${aba === 'previa' ? '' : 'hidden lg:block'}`} aria-label="Prévia">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="rotulo">Prévia, com dados de exemplo</p>
            <div className="inline-flex rounded-lg border border-ink-700 p-0.5" role="group" aria-label="Largura da prévia">
              <button type="button" aria-pressed={largura === 'pc'} onClick={() => setLargura('pc')} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${largura === 'pc' ? 'bg-ink-800 text-paper-50' : 'text-paper-300'}`}>
                <Monitor aria-hidden className="h-4 w-4" /> Computador
              </button>
              <button type="button" aria-pressed={largura === 'celular'} onClick={() => setLargura('celular')} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${largura === 'celular' ? 'bg-ink-800 text-paper-50' : 'text-paper-300'}`}>
                <Smartphone aria-hidden className="h-4 w-4" /> Celular
              </button>
            </div>
          </div>
          <div className="mt-3 rounded-lg border border-ink-700 bg-ink-950/40 p-3">
            <p className="truncate text-sm text-paper-300">
              <span className="text-paper-500">Assunto: </span>
              <span data-testid="previa-assunto" className="text-paper-100">
                {previa?.subject ?? '…'}
              </span>
            </p>
          </div>
          {/* sandbox sem nada liberado: o HTML do modelo nao executa nada nem sai desta moldura */}
          <iframe
            title="Prévia do e-mail"
            sandbox=""
            srcDoc={previa?.html ?? ''}
            className="mt-3 h-[calc(100vh-360px)] min-h-[320px] rounded-lg border border-ink-700 bg-white"
            style={{ width: largura === 'pc' ? '100%' : '390px', maxWidth: '100%' }}
          />
          <p className="mt-2 text-sm text-paper-500">A prévia usa dados de exemplo; imagens de outros endereços não aparecem aqui, mas aparecem no e-mail.</p>
        </section>
      </div>
    </>
  );
}

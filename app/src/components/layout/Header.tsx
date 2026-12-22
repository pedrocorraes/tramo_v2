import React, { useState, useEffect } from "react";
import { LogOut, ChevronDown, User, CircleQuestionMark, BookOpen } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useTheme } from "../../contexts/ThemeContext";
import { useRoleLabels } from "../../contexts/RoleLabelsContext.tsx";
import { useSocios } from "../../contexts/SociosContext.tsx";
import { memberRoleLabel } from "../../utils/roleLabels.ts";
import { sessionService } from "../../services/sessionService.ts";
import WorkShiftWidget from "./WorkShiftWidget.tsx";
import HeaderTimer from "./HeaderTimer.tsx";
import NotificationBell from "./NotificationBell";
import { useMyWorkState } from "../../hooks/useMyWorkState.ts";
import { useHeaderTimerActions } from "../../hooks/useHeaderTimerActions.ts";
import { useHoverDismiss } from "../../hooks/useHoverDismiss.ts";
import TramoLogo from "../ui/TramoLogo.tsx";
import AppearanceModeSelector from "../ui/AppearanceModeSelector.tsx";
import { useHelpDrawer } from "../../contexts/HelpDrawerContext.tsx";
import { canChooseAppearance } from "../../utils/appearance.ts";

const Header: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [showDropdown, setShowDropdown] = useState(false);
  // Item 296: no computador (mouse), o menu da foto fecha sozinho quando o mouse sai do botão e do menu e fica fora por
  // ~400 ms (voltando antes, continua aberto). Clicar fora e Esc continuam fechando. No celular (toque) nada muda.
  // Item 297: a regra mora em hooks/useHoverDismiss.ts, a mesma do "Opções do dia".
  const profileHover = useHoverDismiss(showDropdown, () => setShowDropdown(false));
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  // Item 272.1 (antes 271.11): logo e nome do escritório vêm do ThemeContext — a mesma leitura da cor; quando o
  // Header monta, a marca já está pronta (o App segura a tela neutra até lá)
  const { officeLogo, officeName } = useTheme();
  const { label: roleLabelOf } = useRoleLabels(); // Item 274.21: nome do papel em português (ou o escolhido pelo escritório)
  const { isSocio } = useSocios(); // Item 4 (Bloco 54): o Administrador sócio aparece como "Sócio"

  // Item 234 — cronômetro da tarefa e estado do dia só para usuários internos (mesma regra do DayGuard:
  // nada em GuestLayout/is_guest nem role client). Hooks ANTES do `if (!user) return null`.
  const isInternal = !!user && !user.is_guest && user.role !== "client";
  const { openScreenHelp } = useHelpDrawer(); // Central de Ajuda: "Ajuda sobre esta tela"
  const { timer, day, pausedTask, dismissPausedTask } = useMyWorkState(isInternal);
  // Item 278.8: se o banco recusar o "Continuar" (sem acesso à tarefa), ela sai do cabeçalho
  const timerActions = useHeaderTimerActions(timer, { pausedTask, onContinueRefused: (task) => { void dismissPausedTask(task.logId); } });
  const centerBusy = !!timer || !!pausedTask || day.state === "paused";
  // Item 295.1: há uma TAREFA no centro (cronômetro ou tarefa pausada com o dia ligado). As duas cápsulas ficam sempre
  // visíveis e lado a lado: até 1279 px some o nome da pessoa (fica a foto) e o botão do dia fica só com o ponto, o tempo
  // e a setinha; abaixo de 1024 px some também a logo. O nome da tarefa encurta com reticências; nada se sobrepõe.
  const centerTask = !!timer || (!!pausedTask && (day.state === "working" || day.state === "paused"));

  useEffect(() => {
    const fetchUserData = async () => {
      if (!user) return;
      try {
        // Só a foto do perfil — a marca do escritório é do ThemeContext (Item 272.1)
        const avatar = await sessionService.getMyAvatarUrl();
        if (avatar) setAvatarUrl(avatar);
      } catch (error) {
        console.error("Erro ao carregar dados do usuário:", error);
      }
    };
    fetchUserData();
  }, [user]);

  if (!user) return null;

  const handleLogout = async () => {
    await logout();
    setShowDropdown(false);
    navigate("/login");
  };

  const handleNavigate = (path: string) => {
    navigate(path);
    setShowDropdown(false);
  };

  return (
     <header className="flex h-20 shrink-0 items-center border-b border-gray-300 bg-white px-3 md:px-6 shadow-sm z-40 md:z-[45] relative">
      {/* Item 284 (correção 1): no computador o cabeçalho fica acima da barra lateral (z-40) — as janelinhas que saem dele
          (pausa da tarefa, "Voltar para a tarefa?", menu do dia, sino, perfil) ficavam por baixo dela. Continua abaixo das
          janelas (z-50); no celular fica z-40, para as gavetas com fundo escuro continuarem cobrindo o cabeçalho. */}
      {/* Lado Esquerdo: Logo (no celular some enquanto há cronômetro, tarefa pausada no cabeçalho ou dia em pausa, para caber) */}
      <div className={`items-center space-x-3 shrink-0 ${centerTask ? "hidden lg:flex" : centerBusy ? "hidden md:flex" : "flex"}`}>
        {officeLogo ? (
          <img
            src={officeLogo}
            alt={officeName}
            className="h-8 w-auto object-contain max-w-[120px]"
          />
        ) : (
          <TramoLogo className="h-12 w-[200px] object-cover" />
        )}
      </div>

      {/* Centro: cronômetro da tarefa (ou "Dia em pausa"). Sem nenhum dos dois, o espaço fica vazio como sempre foi */}
      <div className="flex-1 min-w-0 flex justify-center px-1 md:px-4">
        {isInternal && (
          <HeaderTimer
            timer={timer}
            day={day}
            pausedTask={pausedTask}
            continuing={timerActions.continuing}
            resumeQuestion={timerActions.resumeQuestion}
            choice={timerActions.choice}
            taskToOpen={timerActions.taskToOpen}
            onPauseTask={timerActions.pauseTaskOnly}
            onOpenTask={timerActions.openTask}
            onKeepStatus={timerActions.keepStatus}
            onUndoEndDay={timerActions.undoEndDay}
            onMarkDone={timerActions.markDone}
            onMarkBlocked={timerActions.markBlocked}
            onCloseTask={timerActions.closeTask}
            onContinueTask={timerActions.continueTask}
            onDismissTask={(task) => { void dismissPausedTask(task.logId); }}
            onAnswerResume={timerActions.answerResume}
            blockedAsk={timerActions.blockedAsk}
            onCancelBlocked={timerActions.cancelBlocked}
            onConfirmBlocked={(reason) => { void timerActions.confirmBlocked(reason); }}
          />
        )}
      </div>

      {/* Lado Direito: Widgets e Perfil */}
      <div className={`flex items-center shrink-0 ${centerTask ? "gap-1.5 md:gap-3 2xl:gap-6" : "gap-1.5 md:gap-6"}`}>
        {/* WIDGET DO DIA (iniciar / pausar / retomar / encerrar) — compacto abaixo de md */}
        {isInternal && (
          <WorkShiftWidget
            day={day}
            hasOpenTimer={!!timer}
            onPauseTask={timerActions.pauseTaskOnly}
            onResumeDay={timerActions.resumeDay}
            compact={centerTask}
          />
        )}

        <div className="h-8 w-px bg-gray-200 hidden md:block"></div>

        <NotificationBell />

        <div className="relative">
          <button
            onClick={() => setShowDropdown(!showDropdown)}
            {...profileHover}
            // aberto, o botão fica acima da camada que fecha o menu no clique fora (z-40) — senão ela o cobre, o navegador
            // entende que o mouse saiu do botão e o menu fechava sozinho com o mouse parado em cima dele
            className={`flex items-center gap-1 sm:gap-3 p-1.5 pr-1.5 sm:pr-3 rounded-full hover:bg-gray-50 border border-transparent hover:border-gray-200 transition-all group ${showDropdown ? "relative z-50" : ""}`}
          >
            {/* Avatar */}
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt="Avatar"
                className="w-9 h-9 rounded-full object-cover shadow-md border border-gray-100"
              />
            ) : (
              <div className="w-9 h-9 bg-primary-600 rounded-full flex items-center justify-center shadow-md text-white font-bold">
                {user.name.charAt(0).toUpperCase()}
              </div>
            )}

            <div className={`text-left ${centerTask ? "hidden xl:block" : "hidden sm:block"}`}>
              <p className="max-w-[11rem] truncate text-sm font-bold text-gray-700 leading-tight group-hover:text-primary-700">
                {user.name}
              </p>
              <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">
                {user.role === "admin" && isSocio(user.id) ? memberRoleLabel(user.role, true) : roleLabelOf(user.role)}
              </p>
            </div>
            <ChevronDown
              size={16}
              className={`${centerTask ? "hidden xl:block" : "hidden sm:block"} text-gray-400 transition-transform ${showDropdown ? "rotate-180" : ""}`}
            />
          </button>

          {/* Dropdown Menu */}
          {showDropdown && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowDropdown(false)}
              />
              <div
                className="absolute right-0 top-full mt-2 w-56 bg-white rounded-xl shadow-xl border border-gray-100 z-50 overflow-hidden"
                {...profileHover}
              >
                <div className="px-4 py-3 border-b border-gray-50 bg-gray-50">
                  <p className="text-sm font-bold text-gray-900">{user.name}</p>
                  <p className="text-xs text-gray-500 truncate">{user.email}</p>
                </div>

                {/* Modo de cor (20/10/2026): é da pessoa, não do escritório nem do plano — por isso aqui, no menu do perfil,
                    e não em Configurações. Quem vê: a chave única em utils/appearance.ts (liberado para toda a equipe em 20/10/2026; portal fora). */}
                {canChooseAppearance(user.role) && (
                  <div className="px-3 pt-2.5 pb-1.5 border-b border-gray-50">
                    <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-gray-400">
                      Modo de cor
                    </p>
                    <AppearanceModeSelector variant="menu" />
                  </div>
                )}

                <div className="p-1">
                  <button
                    onClick={() => handleNavigate("/profile")}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-lg transition-colors"
                  >
                    <User size={16} />
                    <span>Meu Perfil</span>
                  </button>

                  {/* Central de Ajuda (revisão do Pedro, 27/10/2026): o "?" saiu do cabeçalho; aqui, a ajuda da tela atual
                      (a gaveta à direita) e a Central inteira */}
                  {isInternal && (
                    <>
                      <button
                        onClick={() => { setShowDropdown(false); openScreenHelp(); }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-lg transition-colors"
                      >
                        <CircleQuestionMark size={16} />
                        <span>Ajuda sobre esta tela</span>
                      </button>
                      <button
                        onClick={() => handleNavigate("/ajuda")}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-lg transition-colors"
                      >
                        <BookOpen size={16} />
                        <span>Central de Ajuda</span>
                      </button>
                    </>
                  )}

                  <div className="h-px bg-gray-100 my-1"></div>

                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors font-medium"
                  >
                    <LogOut size={16} />
                    <span>Sair do Sistema</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Building2,
  FolderOpen,
  HardHat,
  RefreshCw,
  UserRoundCheck,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext.tsx";
import { useOfficePlans } from "../contexts/PlanContext.tsx";
import {
  GuestProjectSummary,
  projectGuestService,
} from "../services/projectGuestService.ts";

const GuestProjects: React.FC = () => {
  const { user } = useAuth();
  const [projects, setProjects] = useState<GuestProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    if (!user?.id) {
      setProjects([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    const result = await projectGuestService.listMyActiveGuestProjects(user.id);
    if (result.success) {
      setProjects(result.data || []);
    } else {
      setError(result.error || "Não foi possível carregar seus projetos.");
    }
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  // Item 276.4 (E6, Q-F.2): o acesso segue o plano do escritório de cada projeto — construtor sem o portal do
  // construtor e cliente sem o portal do cliente somem da lista (nada é apagado; voltam no upgrade)
  const officeIds = useMemo(() => projects.map((p) => p.office_id), [projects]);
  const { officeHas, isLoading: plansLoading } = useOfficePlans(officeIds);
  const visibleProjects = useMemo(
    () => projects.filter((p) => officeHas(p.office_id, p.access_level === "builder" ? "builder_portal" : "client_portal")),
    [projects, officeHas],
  );
  const showLoading = loading || (projects.length > 0 && plansLoading);

  return (
    <main className="min-h-full bg-gray-50 px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Seus projetos</h1>
            <p className="mt-1 text-sm text-gray-500">
              Acesse os projetos em que você participa.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadProjects()}
            disabled={loading}
            aria-label="Atualizar projetos"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            Atualizar
          </button>
        </div>

        {showLoading ? (
          <div className="flex min-h-56 items-center justify-center text-primary-600">
            <RefreshCw size={24} className="animate-spin" />
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-white p-5 text-sm text-red-700"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <div className="flex-1">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void loadProjects()}
                className="mt-3 font-semibold text-red-800 underline"
              >
                Tentar novamente
              </button>
            </div>
          </div>
        ) : visibleProjects.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-white px-6 text-center">
            <FolderOpen size={30} className="mb-3 text-gray-300" />
            <h2 className="text-base font-semibold text-gray-800">
              Nenhum projeto disponível
            </h2>
            <p className="mt-1 max-w-md text-sm text-gray-500">
              Quando um escritório conceder acesso a um projeto, ele aparecerá
              aqui.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visibleProjects.map((project) => {
              const isClient = project.access_level === "client";
              const AccessIcon = isClient ? UserRoundCheck : HardHat;
              const card = (
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="rounded-lg bg-primary-50 p-2 text-primary-700">
                      <FolderOpen size={18} />
                    </div>
                    <div className="min-w-0">
                      <h2 className="truncate font-semibold text-gray-900 group-hover:text-primary-800">
                        {project.project_name}
                      </h2>
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-500">
                        <Building2 size={14} className="shrink-0" />
                        <span className="truncate">{project.office_name}</span>
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-xs font-medium ${isClient ? "border-primary-200 bg-primary-50 text-primary-700" : "border-orange-200 bg-orange-50 text-orange-700"}`}
                  >
                    <AccessIcon size={12} />
                    {isClient ? "Cliente" : "Construtor"}
                  </span>
                </div>
              );

              return (
                <Link
                  key={project.id}
                  to={`/guest/project/${project.project_id}`}
                  className="group rounded-xl border border-gray-200 bg-white p-5 transition-colors hover:border-primary-300 hover:bg-primary-50/30 focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  {card}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
};

export default GuestProjects;

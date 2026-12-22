import React, { ReactNode } from 'react';
import { usePermission } from '../../hooks/usePermission';
import { Permission, Role } from '../../config/rbac-rules';
import { usePlan } from '../../contexts/PlanContext.tsx';
import { FeatureKey } from '../../config/plans.ts';
import UpgradeNotice, { canSeeUpgradeNotice } from '../plans/UpgradeNotice.tsx';

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

interface ProtectProps {
    /**
     * Children to render if user has permission
     */
    children: ReactNode;

    /**
     * Required permission(s) to view the content
     * Can be a single permission or an array of permissions
     */
    permission?: Permission | Permission[];

    /**
     * Required role to view the content
     */
    role?: Role;

    /**
     * Minimum role level required (checks hierarchy)
     */
    minRole?: Role;

    /**
     * Check if user is owner of a resource
     */
    isOwnerOf?: string | null;

    /**
     * Logic for multiple permissions
     * - 'any': User needs at least one permission (OR logic)
     * - 'all': User needs all permissions (AND logic)
     * @default 'all'
     */
    requirementMode?: 'any' | 'all';

    /**
     * Fallback content to render if user doesn't have permission
     * If not provided, nothing will be rendered
     */
    fallback?: ReactNode;

    /**
     * Custom condition function for advanced permission logic
     * If provided, this will be used instead of permission/role checks
     */
    condition?: () => boolean;

    /**
     * Invert the permission check
     * Useful for showing content only when user DOESN'T have permission
     * @default false
     */
    invert?: boolean;

    /**
     * Item 276.1 (Parte E, E3): função do PLANO exigida (todas, quando for uma lista). Papel e plano são E:
     * `minRole="manager"` + `feature="metrics"` só renderiza para manager+ COM Métricas no plano.
     */
    feature?: FeatureKey | FeatureKey[];

    /**
     * Item 276.1: quando SÓ o plano falha, owner/admin/manager veem o cadeado ("Disponível no plano Pro" +
     * "Conhecer os planos") no lugar do conteúdo; team/member/convidados veem o `fallback` (nada, por padrão).
     * `false` = nunca mostrar o cadeado (usar o `fallback`).
     * @default true
     */
    upgradeHint?: boolean;

    /** Item 276.1: como o cadeado aparece — `inline` (botão/aba), `block` (bloco), `page` (rota inteira). @default 'inline' */
    hintVariant?: 'chip' | 'inline' | 'block' | 'page';

    /** Item 276.1: rótulo do cadeado (padrão: o nome da função no catálogo) */
    hintLabel?: string;
}

// ============================================================================
// COMPONENT
// ============================================================================

/**
 * Protect Component - Conditional rendering based on permissions
 * 
 * This component wraps content that should only be visible to users
 * with specific permissions or roles.
 * 
 * @example
 * // Simple permission check
 * <Protect permission="edit_project">
 *   <button>Edit Project</button>
 * </Protect>
 * 
 * @example
 * // Multiple permissions (all required)
 * <Protect permission={['edit_project', 'delete_project']}>
 *   <button>Manage Project</button>
 * </Protect>
 * 
 * @example
 * // Multiple permissions (any required)
 * <Protect permission={['edit_project', 'view_project']} requirementMode="any">
 *   <ProjectDetails />
 * </Protect>
 * 
 * @example
 * // Role-based check
 * <Protect role="admin">
 *   <AdminPanel />
 * </Protect>
 * 
 * @example
 * // Minimum role level check
 * <Protect minRole="manager">
 *   <TeamManagement />
 * </Protect>
 * 
 * @example
 * // Resource ownership check
 * <Protect isOwnerOf={task.assigned_to}>
 *   <button>Edit My Task</button>
 * </Protect>
 * 
 * @example
 * // With fallback
 * <Protect permission="view_financial" fallback={<div>Access Denied</div>}>
 *   <FinancialReport />
 * </Protect>
 * 
 * @example
 * // Custom condition
 * <Protect condition={() => user.id === project.owner_id && project.status === 'active'}>
 *   <ArchiveButton />
 * </Protect>
 * 
 * @example
 * // Inverted check (show only if user DOESN'T have permission)
 * <Protect permission="view_financial" invert>
 *   <UpgradePrompt />
 * </Protect>
 */
export const Protect: React.FC<ProtectProps> = ({
    children,
    permission,
    role,
    minRole,
    isOwnerOf,
    requirementMode = 'all',
    fallback = null,
    condition,
    invert = false,
    feature,
    upgradeHint = true,
    hintVariant = 'inline',
    hintLabel,
}) => {
    const permissionHook = usePermission();
    const plan = usePlan();

    // Item 276.1: o eixo do PAPEL (as checagens de sempre). Sem nenhuma checagem de papel e com `feature`, o papel
    // passa (o gate é só de plano); sem checagem nenhuma, continua negando por padrão.
    const roleChecksGiven = !!condition || isOwnerOf !== undefined || !!role || !!minRole || !!permission;

    // Determine if user has access (role axis)
    const roleAccess = (() => {
        if (!roleChecksGiven && feature) return true;
        // Custom condition takes precedence
        if (condition) {
            return condition();
        }

        // Resource ownership check
        if (isOwnerOf !== undefined) {
            return permissionHook.isOwnerOf(isOwnerOf);
        }

        // Role check (exact match)
        if (role) {
            return permissionHook.hasRole(role);
        }

        // Minimum role level check
        if (minRole) {
            return permissionHook.hasMinRole(minRole);
        }

        // Permission check
        if (permission) {
            // Single permission
            if (typeof permission === 'string') {
                return permissionHook.can(permission);
            }

            // Multiple permissions
            if (Array.isArray(permission)) {
                if (requirementMode === 'any') {
                    return permissionHook.canAny(permission);
                } else {
                    return permissionHook.canAll(permission);
                }
            }
        }

        // If no checks specified, deny access by default
        return false;
    })();

    // Item 276.1: o eixo do PLANO — nunca decide com o plano ainda não carregado
    if (feature && plan.isLoading) return null;
    const featureList = feature ? (Array.isArray(feature) ? feature : [feature]) : [];
    const planAccess = featureList.every((f) => plan.has(f));
    const hasAccess = roleAccess && planAccess;

    // Apply invert logic
    const shouldRender = invert ? !hasAccess : hasAccess;

    if (shouldRender) return <>{children}</>;

    // Item 276.1: só o plano faltou → cadeado para owner/admin/manager (Q-E.3, I-3)
    if (!invert && roleAccess && !planAccess && upgradeHint && canSeeUpgradeNotice(permissionHook.role)) {
        const missing = featureList.find((f) => !plan.has(f)) ?? featureList[0];
        return <UpgradeNotice feature={missing} variant={hintVariant} label={hintLabel} />;
    }

    // Render fallback
    return <>{fallback}</>;
};

// ============================================================================
// CONVENIENCE COMPONENTS
// ============================================================================

/**
 * Show content only to admins and owners
 */
export const ProtectAdmin: React.FC<{ children: ReactNode; fallback?: ReactNode }> = ({
    children,
    fallback
}) => (
    <Protect minRole="admin" fallback={fallback}>
        {children}
    </Protect>
);

/**
 * Show content only to managers and above
 */
export const ProtectManager: React.FC<{ children: ReactNode; fallback?: ReactNode }> = ({
    children,
    fallback
}) => (
    <Protect minRole="manager" fallback={fallback}>
        {children}
    </Protect>
);

/**
 * Show content only to team members and above
 */
export const ProtectTeam: React.FC<{ children: ReactNode; fallback?: ReactNode }> = ({
    children,
    fallback
}) => (
    <Protect minRole="team" fallback={fallback}>
        {children}
    </Protect>
);

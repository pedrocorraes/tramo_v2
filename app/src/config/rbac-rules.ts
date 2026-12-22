/**
 * RBAC (Role-Based Access Control) Configuration
 * 
 * This file defines all roles and permissions for the Tramo platform.
 * Roles are hierarchical and permissions are granular.
 */

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

/**
 * Available roles in the system
 */
import { roleLabel } from '../utils/roleLabels.ts';

export type Role = 'owner' | 'admin' | 'manager' | 'team' | 'member' | 'client';

/**
 * Available permissions/actions in the system
 */
export type Permission =
    // Financial permissions
    | 'view_financial'
    | 'edit_financial'
    | 'delete_financial'
    | 'manage_subscription'

    // Project permissions
    | 'view_project'
    | 'create_project'
    | 'edit_project'
    | 'delete_project'
    | 'archive_project'

    // Briefing permissions
    | 'view_briefing'
    | 'create_briefing'
    | 'edit_briefing'
    | 'delete_briefing'
    | 'edit_own_briefing'

    // Task permissions
    | 'view_task'
    | 'create_task'
    | 'edit_task'
    | 'delete_task'
    | 'edit_own_task'
    | 'assign_task'

    // Team permissions
    | 'view_team'
    | 'manage_team'
    | 'invite_member'
    | 'remove_member'
    | 'change_roles'

    // Client permissions
    | 'view_client'
    | 'create_client'
    | 'edit_client'
    | 'delete_client'

    // Template permissions
    | 'view_template'
    | 'create_template'
    | 'edit_template'
    | 'delete_template'

    // Settings permissions
    | 'view_settings'
    | 'edit_settings'
    | 'manage_billing'

    // Calendar permissions
    | 'view_calendar'
    | 'edit_calendar'

    // Pipeline permissions
    | 'view_pipeline'
    | 'edit_pipeline'

    // Reports permissions
    | 'view_reports'
    | 'export_reports';

// ============================================================================
// ROLE HIERARCHY
// ============================================================================

/**
 * Role hierarchy levels (higher number = more permissions)
 */
export const ROLE_HIERARCHY: Record<Role, number> = {
    owner: 6,
    admin: 5,
    manager: 4,
    team: 3,
    member: 2,
    client: 1,
};

/**
 * Check if a role has higher or equal hierarchy level than another
 */
export function hasRoleLevel(userRole: Role, requiredRole: Role): boolean {
    return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[requiredRole];
}

// ============================================================================
// PERMISSION RULES
// ============================================================================

/**
 * Permission rules for each role
 * - Use '*' for wildcard (all permissions)
 * - List specific permissions for granular control
 */
export const ROLE_PERMISSIONS: Record<Role, Permission[] | '*'> = {
    /**
     * OWNER: Full access to everything including billing and subscription
     */
    owner: '*',

    /**
     * ADMIN: Full access to system except billing/subscription management
     */
    admin: '*',

    /**
     * MANAGER: Project and team management, no financial access
     */
    manager: [
        // Projects
        'view_project',
        'create_project',
        'edit_project',
        'delete_project',
        'archive_project',

        // Briefings
        'view_briefing',
        'create_briefing',
        'edit_briefing',
        'delete_briefing',

        // Tasks
        'view_task',
        'create_task',
        'edit_task',
        'delete_task',
        'assign_task',

        // Team
        'view_team',
        'manage_team',
        'invite_member',

        // Clients
        'view_client',
        'create_client',
        'edit_client',
        'delete_client',

        // Templates
        'view_template',
        'create_template',
        'edit_template',
        'delete_template',

        // Calendar & Pipeline
        'view_calendar',
        'edit_calendar',
        'view_pipeline',
        'edit_pipeline',

        // Reports
        'view_reports',
        'export_reports',

        // Settings (limited)
        'view_settings',
    ],

    /**
     * TEAM: Senior/Mid-level architect - can edit projects and briefings
     */
    team: [
        // Projects
        'view_project',
        'create_project',
        'edit_project',

        // Briefings
        'view_briefing',
        'create_briefing',
        'edit_briefing',

        // Tasks
        'view_task',
        'create_task',
        'edit_task',
        'edit_own_task',

        // Clients
        'view_client',
        'create_client',
        'edit_client',

        // Templates
        'view_template',
        'create_template',
        'edit_template',

        // Calendar & Pipeline
        'view_calendar',
        'edit_calendar',
        'view_pipeline',

        // Reports
        'view_reports',

        // Settings (view only)
        'view_settings',
    ],

    /**
     * MEMBER: Junior/Intern - view projects and briefings, edit only own tasks
     */
    member: [
        // Projects (view only)
        'view_project',

        // Briefings (view only)
        'view_briefing',

        // Tasks (limited edit)
        'view_task',
        'edit_own_task',

        // Clients (view only)
        'view_client',

        // Templates (view only)
        'view_template',

        // Calendar (view only)
        'view_calendar',

        // Pipeline (view only)
        'view_pipeline',

        // Settings (view only)
        'view_settings',
    ],

    /**
     * CLIENT: External client - very restricted view-only access
     */
    client: [
        // Projects (view only their own)
        'view_project',

        // Briefings (view and edit their own)
        'view_briefing',
        'edit_own_briefing',

        // Tasks (view only)
        'view_task',

        // Calendar (view only)
        'view_calendar',
    ],
};

// ============================================================================
// PERMISSION CHECKER
// ============================================================================

/**
 * Check if a role has a specific permission
 */
export function hasPermission(role: Role | null | undefined, permission: Permission): boolean {
    if (!role) return false;

    const permissions = ROLE_PERMISSIONS[role];

    // Wildcard check (owner and admin have all permissions)
    if (permissions === '*') return true;

    // Check if permission exists in the role's permission list
    return permissions.includes(permission);
}

/**
 * Check if a role has ANY of the specified permissions
 */
export function hasAnyPermission(role: Role | null | undefined, permissions: Permission[]): boolean {
    return permissions.some(permission => hasPermission(role, permission));
}

/**
 * Check if a role has ALL of the specified permissions
 */
export function hasAllPermissions(role: Role | null | undefined, permissions: Permission[]): boolean {
    return permissions.every(permission => hasPermission(role, permission));
}

// ============================================================================
// ROLE UTILITIES
// ============================================================================

/**
 * Get human-readable role name
 */
export function getRoleLabel(role: Role): string {
    // Item 274.21: fonte única dos nomes (padrão em português ou o que o escritório escolheu)
    return roleLabel(role);
}

/**
 * Get role description
 */
export function getRoleDescription(role: Role): string {
    const descriptions: Record<Role, string> = {
        owner: 'Acesso total ao sistema incluindo assinatura e cobrança',
        admin: 'Acesso total ao sistema exceto gerenciamento de assinatura',
        manager: 'Gerenciamento de projetos e equipe, sem acesso financeiro',
        team: 'Arquiteto pleno/sênior - edita projetos e briefings',
        member: 'Estagiário/júnior - visualiza projetos, edita apenas suas tarefas',
        client: 'Cliente externo - acesso restrito apenas aos seus projetos',
    };
    return descriptions[role];
}

/**
 * Get all available roles
 */
export function getAllRoles(): Role[] {
    return ['owner', 'admin', 'manager', 'team', 'member', 'client'];
}

/**
 * Validate if a string is a valid role
 */
export function isValidRole(role: string): role is Role {
    return getAllRoles().includes(role as Role);
}

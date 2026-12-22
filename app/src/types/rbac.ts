/**
 * RBAC Type Definitions
 * 
 * Core type definitions for Role-Based Access Control in Tramo
 */

// ============================================================================
// ROLE TYPES
// ============================================================================

/**
 * Available roles in the Tramo system
 * 
 * Hierarchy (highest to lowest):
 * - owner: Full access + subscription management
 * - admin: Full access (except subscription)
 * - manager: Project & team management (no financial)
 * - team: Create projects, view own tasks
 * - member: View projects, edit own tasks only
 * - client: Restricted area (future use)
 */
import { roleLabel } from '../utils/roleLabels.ts';

export type Role = 'owner' | 'admin' | 'manager' | 'team' | 'member' | 'client';

/**
 * Check if a string is a valid Role
 */
export function isValidRole(role: string): role is Role {
    return ['owner', 'admin', 'manager', 'team', 'member', 'client'].includes(role);
}

/**
 * Get human-readable label for a role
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
        team: 'Cria projetos e visualiza tarefas próprias',
        member: 'Visualiza projetos e edita apenas suas próprias tarefas',
        client: 'Acesso restrito à área do cliente',
    };
    return descriptions[role];
}

// ============================================================================
// USER TYPES
// ============================================================================

/**
 * User profile from database
 */
export interface UserProfile {
    id: string;
    email: string;
    full_name: string | null;
    avatar_url: string | null;
    role: Role;
    created_at: string;
    updated_at: string;
}

/**
 * Authenticated user (used in AuthContext)
 */
export interface AuthUser {
    id: string;
    name: string;
    email: string;
    role: Role;
}

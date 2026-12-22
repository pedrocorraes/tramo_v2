import { useMemo } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
    Role,
    Permission,
    hasPermission as checkPermission,
    hasAnyPermission as checkAnyPermission,
    hasAllPermissions as checkAllPermissions,
    hasRoleLevel,
    isValidRole,
    getRoleLabel,
    getRoleDescription,
} from '../config/rbac-rules';

/**
 * Custom hook for permission checking
 * 
 * Usage:
 * ```tsx
 * const { can, hasRole, role, isOwner, isAdmin } = usePermission();
 * 
 * if (can('edit_project')) {
 *   // Show edit button
 * }
 * 
 * if (hasRole('admin')) {
 *   // Show admin panel
 * }
 * ```
 */
export function usePermission() {
    const { user } = useAuth();

    // Extract and validate role from user
    const role = useMemo<Role | null>(() => {
        if (!user?.role) return null;

        // Validate that the role is a valid Role type
        if (isValidRole(user.role)) {
            return user.role as Role;
        }

        // Fallback to 'member' if role is invalid
        console.warn(`Invalid role detected: ${user.role}. Defaulting to 'member'.`);
        return 'member';
    }, [user?.role]);

    /**
     * Check if the current user has a specific permission
     * 
     * @param permission - The permission to check
     * @returns true if user has the permission, false otherwise
     */
    const can = (permission: Permission): boolean => {
        return checkPermission(role, permission);
    };

    /**
     * Check if the current user has ANY of the specified permissions
     * 
     * @param permissions - Array of permissions to check
     * @returns true if user has at least one permission, false otherwise
     */
    const canAny = (permissions: Permission[]): boolean => {
        return checkAnyPermission(role, permissions);
    };

    /**
     * Check if the current user has ALL of the specified permissions
     * 
     * @param permissions - Array of permissions to check
     * @returns true if user has all permissions, false otherwise
     */
    const canAll = (permissions: Permission[]): boolean => {
        return checkAllPermissions(role, permissions);
    };

    /**
     * Check if the current user has a specific role
     * 
     * @param requiredRole - The role to check
     * @returns true if user has the exact role, false otherwise
     */
    const hasRole = (requiredRole: Role): boolean => {
        return role === requiredRole;
    };

    /**
     * Check if the current user has a role level equal or higher than required
     * 
     * @param requiredRole - The minimum role level required
     * @returns true if user's role level is >= required role level
     */
    const hasMinRole = (requiredRole: Role): boolean => {
        if (!role) return false;
        return hasRoleLevel(role, requiredRole);
    };

    /**
     * Check if user is the owner of a resource
     * Useful for checking if user can edit their own content
     * 
     * @param resourceOwnerId - The ID of the resource owner
     * @returns true if current user is the owner of the resource
     */
    const isOwnerOf = (resourceOwnerId: string | null | undefined): boolean => {
        if (!user?.id || !resourceOwnerId) return false;
        return user.id === resourceOwnerId;
    };

    // Convenience boolean flags for common role checks
    const isOwner = role === 'owner';
    const isAdmin = role === 'admin';
    const isManager = role === 'manager';
    const isTeam = role === 'team';
    const isMember = role === 'member';
    const isClient = role === 'client';

    // Check if user has elevated privileges (owner or admin)
    const isElevated = isOwner || isAdmin;

    // Check if user can manage content (owner, admin, or manager)
    const canManage = isOwner || isAdmin || isManager;

    // Get role label and description
    const roleLabel = role ? getRoleLabel(role) : 'Sem permissão';
    const roleDescription = role ? getRoleDescription(role) : '';

    return {
        // Permission checkers
        can,
        canAny,
        canAll,

        // Role checkers
        hasRole,
        hasMinRole,
        isOwnerOf,

        // Current role info
        role,
        roleLabel,
        roleDescription,

        // Convenience flags
        isOwner,
        isAdmin,
        isManager,
        isTeam,
        isMember,
        isClient,
        isElevated,
        canManage,

        // User info
        userId: user?.id || null,
        isAuthenticated: !!user,
    };
}

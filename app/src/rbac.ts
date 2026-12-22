/**
 * RBAC System - Main Export
 * 
 * This file provides a convenient single import point for the RBAC system.
 */

// Configuration and types
export {
    type Role,
    type Permission,
    ROLE_HIERARCHY,
    ROLE_PERMISSIONS,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    hasRoleLevel,
    getRoleLabel,
    getRoleDescription,
    getAllRoles,
    isValidRole,
} from './config/rbac-rules';

// Hook
export { usePermission } from './hooks/usePermission';

// Components
export {
    Protect,
    ProtectAdmin,
    ProtectManager,
    ProtectTeam,
} from './components/auth/Protect';

import { useAuth } from '../contexts/AuthContext';
import { Role, isValidRole } from '../types/rbac';

/**
 * Hook to get the current user's role
 * 
 * @returns The user's role or null if not authenticated
 * 
 * @example
 * ```tsx
 * function MyComponent() {
 *   const role = useUserRole();
 *   
 *   if (role === 'admin') {
 *     return <AdminPanel />;
 *   }
 *   
 *   return <RegularView />;
 * }
 * ```
 */
export function useUserRole(): Role | null {
    const { user } = useAuth();

    if (!user?.role) {
        return null;
    }

    // Validate that the role is a valid Role type
    if (isValidRole(user.role)) {
        return user.role as Role;
    }

    // If role is invalid, log warning and return null
    console.warn(`Invalid role detected: ${user.role}`);
    return null;
}

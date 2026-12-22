import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Role } from '../../../types/rbac';
import { useRoleLabels } from '../../../contexts/RoleLabelsContext.tsx';
import { ADMINISTRADOR_DESCRICAO, roleDescription, SOCIO_DESCRICAO, SOCIO_LABEL } from '../../../utils/roleLabels.ts';

// Item 4 (decisões do Pedro, 09 e 11/12/2026): cada cartão da Equipe tem o seu "Adicionar …" e o papel vem do cartão — a janela
// não tem lista de papéis. Mostra o papel que será dado e a frase do que ele significa. "Adicionar sócio" (cartão Sócios, só o
// Titular) abre com socio = true: o convite vai como Administrador e quem chama grava a chave no convite pendente (Bloco 54).
interface InviteMemberModalProps {
    isOpen: boolean;
    onClose: () => void;
    defaultRole: Role;
    onInvite: (email: string, role: Role, fullName?: string, socio?: boolean) => Promise<void>;
    /** Item 4: o convite do cartão Sócios (o papel admin com a chave do Titular) */
    socio?: boolean;
}

const InviteMemberModal: React.FC<InviteMemberModalProps> = ({
    isOpen,
    onClose,
    defaultRole,
    onInvite,
    socio = false,
}) => {
    const [email, setEmail] = useState('');
    const comoSocio = socio && defaultRole === 'admin';
    const [fullName, setFullName] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState('');

    // Item 274.21: nome do papel pela fonte única (padrão ou escolhido pelo escritório)
    const { label: getRoleLabel } = useRoleLabels();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!email || !email.includes('@')) {
            setError('Por favor, insira um e-mail válido');
            return;
        }

        if (!fullName || fullName.trim().length === 0) {
            setError('Por favor, insira o nome completo');
            return;
        }

        setIsSubmitting(true);
        try {
            await onInvite(email, defaultRole, fullName, comoSocio);
            // Reset form
            setEmail('');
            setFullName('');
            onClose();
        } catch (err: any) {
            setError(err.message || 'Erro ao enviar convite');
        } finally {
            setIsSubmitting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-gray-200">
                    <h2 className="text-xl font-bold text-gray-900">Convidar Membro</h2>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-600 transition-colors"
                        disabled={isSubmitting}
                    >
                        <X size={24} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {/* Item 4: o papel vem do cartão — o nome e a frase do que ele significa, sem lista para trocar */}
                    <div className="bg-primary-50 border border-primary-200 rounded-lg p-3" data-papel-convite>
                        <p className="text-sm text-gray-600">Convidando como:</p>
                        <p className="text-lg font-bold text-primary-600">{comoSocio ? SOCIO_LABEL.singular : getRoleLabel(defaultRole)}</p>
                        {(() => {
                            const frase = comoSocio ? SOCIO_DESCRICAO : defaultRole === 'admin' ? ADMINISTRADOR_DESCRICAO : roleDescription(defaultRole);
                            return frase ? <p className="text-xs text-gray-600 mt-1">{frase}</p> : null;
                        })()}
                    </div>

                    {/* Full Name Input */}
                    <div>
                        <label htmlFor="fullName" className="block text-sm font-medium text-gray-700 mb-1">
                            Nome Completo <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            id="fullName"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                            placeholder="Nome do membro"
                            required
                            disabled={isSubmitting}
                        />
                    </div>

                    {/* Email Input */}
                    <div>
                        <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                            E-mail <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="email"
                            id="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                            placeholder="exemplo@email.com"
                            required
                            disabled={isSubmitting}
                        />
                    </div>

                    {/* Error Message */}
                    {error && (
                        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                            {error}
                        </div>
                    )}

                    {/* Buttons */}
                    <div className="flex gap-3 pt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
                            disabled={isSubmitting}
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? 'Enviando...' : 'Enviar Convite'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default InviteMemberModal;

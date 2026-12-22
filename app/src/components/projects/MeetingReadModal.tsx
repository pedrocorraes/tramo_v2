import React, { useEffect } from 'react';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { FileText, Calendar, X, Lock } from 'lucide-react';
import { formatStoredDay } from '../../utils/dateOnly.ts';

// Item 270 (R2b): leitura da ata inteira (título, data e conteúdo), só leitura — usada pelo portal do cliente.
// O conteúdo passa pelo editor em modo leitura (o Quill só monta os formatos que conhece), em vez de ir direto
// como HTML para a página do convidado.

export interface MeetingReadModalMeeting {
    title: string;
    date: string;
    content: string;
}

interface MeetingReadModalProps {
    meeting: MeetingReadModalMeeting | null;
    onClose: () => void;
}

const READ_ONLY_MODULES = { toolbar: false };

const MeetingReadModal: React.FC<MeetingReadModalProps> = ({ meeting, onClose }) => {
    useEffect(() => {
        if (!meeting) return;
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [meeting, onClose]);

    if (!meeting) return null;

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
            <div
                className="bg-white w-full max-w-4xl max-h-[85vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
                onClick={e => e.stopPropagation()}
            >
                <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                    <div className="flex items-center gap-2 text-gray-800 font-bold text-lg">
                        <FileText size={20} className="text-primary-600" />
                        Visualizar Ata
                        <span className="ml-2 bg-orange-100 text-orange-700 text-xs px-2 py-0.5 rounded-full font-normal border border-orange-200 flex items-center gap-1">
                            <Lock size={10} /> Leitura
                        </span>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-full text-gray-500" title="Fechar">
                        <X size={20} />
                    </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="sm:col-span-2">
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Título</label>
                            <h2 className="text-lg font-bold text-gray-900 break-words">{meeting.title}</h2>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Data</label>
                            <div className="text-sm text-gray-700 font-medium flex items-center gap-2">
                                <Calendar size={14} className="text-gray-400" />
                                {formatStoredDay(meeting.date)}
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-400 uppercase mb-2">Conteúdo</label>
                        {meeting.content ? (
                            <div className="bg-gray-50 rounded-xl border border-gray-100 text-gray-700 text-sm leading-relaxed [&_.ql-container]:!border-0 [&_.ql-container]:!text-sm [&_.ql-editor]:p-6">
                                <ReactQuill theme="snow" value={meeting.content} readOnly modules={READ_ONLY_MODULES} />
                            </div>
                        ) : (
                            <p className="text-sm text-gray-400 italic">Sem conteúdo.</p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MeetingReadModal;

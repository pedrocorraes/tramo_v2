import React, { useCallback, useMemo } from 'react';
import { useUserRole } from '../../hooks/useUserRole.ts';
import MeetingMinutesCard from '../meetings/MeetingMinutesCard.tsx';
import { sectorMeetingService } from '../../services/sectorMeetingService.ts';
import type { MeetingMinute, MeetingMinutesAccess, MeetingMinutesSource } from '../../types/meetings.ts';

// ============================================================================
// As atas de reunião de um setor do Escritório (decisão do Pedro de 12/11/2026; Bloco 44): o mesmo card das atas do
// projeto, na largura toda, logo abaixo do quadro do setor. A página Escritório e as atas dos setores são só da gestão
// (Sócio Titular, Sócio-administrador, Gerente) — só ela lê e grava (o banco também: office_sector_meetings); a gestão
// toda muda e exclui qualquer ata do setor. Excluir o setor leva as atas junto (a janela de excluir diz quantas).
// ============================================================================

export const SECTOR_MEETINGS_ANCHOR = 'atas-do-setor';

interface Props {
    sectorId: string;
    onLoaded?: (meetings: MeetingMinute[]) => void;
}

const SectorMeetingMinutes: React.FC<Props> = ({ sectorId, onLoaded }) => {
    const role = useUserRole();
    const gestao = role === 'owner' || role === 'admin' || role === 'manager';
    const canEdit = useCallback(() => gestao, [gestao]);
    const access: MeetingMinutesAccess = useMemo(
        () => ({ canCreate: gestao, canEdit, canDelete: gestao, isLoading: !role }),
        [gestao, canEdit, role],
    );
    const source: MeetingMinutesSource = useMemo(() => ({
        list: () => sectorMeetingService.listBySector(sectorId),
        save: (meetingId, fields) => sectorMeetingService.save(sectorId, meetingId, fields),
        remove: (meetingId) => sectorMeetingService.remove(meetingId),
    }), [sectorId]);
    const draftScope = useMemo(() => ['ata-setor', sectorId], [sectorId]);

    return (
        <MeetingMinutesCard
            id={SECTOR_MEETINGS_ANCHOR}
            source={source}
            access={access}
            draftScope={draftScope}
            urlParam={null}
            className="mt-4"
            onLoaded={onLoaded}
        />
    );
};

export default SectorMeetingMinutes;

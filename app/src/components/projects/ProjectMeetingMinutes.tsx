import React, { useMemo } from 'react';
import { useProjectAccess } from '../../hooks/useProjectAccess.ts';
import { projectMeetingService } from '../../services/projectMeetingService.ts';
import MeetingMinutesCard from '../meetings/MeetingMinutesCard.tsx';
import type { MeetingMinutesAccess, MeetingMinutesSource } from '../../types/meetings.ts';

interface ProjectMeetingMinutesProps {
    projectId: string;
}

// As atas de reunião do projeto (project_meetings). O card é o MeetingMinutesCard (o mesmo das atas dos setores do
// Escritório); aqui ficam só as regras do projeto e o service.
const ProjectMeetingMinutes: React.FC<ProjectMeetingMinutesProps> = ({ projectId }) => {
    // Item 270 (#65): criar ata é de owner/admin/manager e de quem está na equipe do projeto; os outros leem.
    // Item 306 (Bloco 21, decisões de 07/11/2026): o Coordenador cria em qualquer projeto a que chega; o Colaborador só na
    // equipe; alterar: a gestão todas, os outros só a que criaram (sem exigir a equipe); apagar: só a gestão.
    const { canCreateMeeting, canEditMeeting, canDeleteMeeting, isLoading } = useProjectAccess(projectId);
    const access: MeetingMinutesAccess = useMemo(
        () => ({ canCreate: canCreateMeeting, canEdit: canEditMeeting, canDelete: canDeleteMeeting, isLoading }),
        [canCreateMeeting, canEditMeeting, canDeleteMeeting, isLoading],
    );
    const source: MeetingMinutesSource = useMemo(() => ({
        list: () => projectMeetingService.listByProject(projectId),
        save: (meetingId, fields) => projectMeetingService.save(projectId, meetingId, fields),
        remove: (meetingId) => projectMeetingService.remove(meetingId),
    }), [projectId]);
    const draftScope = useMemo(() => ['ata', projectId], [projectId]);

    return <MeetingMinutesCard source={source} access={access} draftScope={draftScope} />;
};

export default ProjectMeetingMinutes;

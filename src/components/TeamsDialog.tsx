"use client";

import TeamPanel from "@/components/TeamPanel";
import Modal from "@/components/ui/Modal";
import { useLang } from "@/lib/i18n";
import type { Team } from "@/types";

export default function TeamsDialog({
  teams,
  currentUserColor,
  onClose,
  onCreated,
  onColorChanged,
}: {
  teams: Team[];
  currentUserColor: string | null;
  onClose: () => void;
  onCreated: () => void;
  onColorChanged: (color: string) => void;
}) {
  const { t } = useLang();
  return (
    <Modal title={t.manageTeams} onClose={onClose}>
      <TeamPanel teams={teams} currentUserColor={currentUserColor} onCreated={onCreated} onColorChanged={onColorChanged} />
    </Modal>
  );
}

"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useHelpers, useStore } from "@/lib/store";
import { Kanban } from "@/components/Kanban";
import { CardModal } from "@/components/CardModal";
import { DocView } from "@/components/ProjectSpace";
import { Button, Empty, Icon } from "@/components/ui";
import { tr } from "@/lib/i18n";

export default function PortalBoard() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}

function Inner() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const { boardById } = useHelpers();
  const router = useRouter();
  const path = usePathname();
  const openId = useSearchParams().get("card");
  const board = boardById(id);

  // A client can only open their own client's boards: anything else looks like it doesn't exist.
  if (!board || board.clientId !== s.me.clientId) {
    return (
      <Empty title={tr("Not found")} sub={tr("This project doesn't exist or isn't shared with you.")}>
        <Link href="/portal" className="text-sm font-semibold text-brand">
          {tr("Back to my projects")}
        </Link>
      </Empty>
    );
  }
  const open = (cid: string | null) => router.replace(cid ? `${path}?card=${cid}` : path, { scroll: false });

  return (
    <div className="-mt-2">
      <div className="mb-5 flex flex-wrap items-center gap-4">
        <span className="h-9 w-1.5 rounded-full" style={{ background: board.color }} />
        <div className="flex-1">
          <p className="text-xs font-medium text-muted">{tr("Project")}</p>
          <h1 className="font-display text-2xl font-semibold">{board.name}</h1>
        </div>
        <Link href="/portal/request">
          <Button variant="outline">
            <Icon name="plus" size={16} /> {tr("New request")}
          </Button>
        </Link>
      </div>
      <p className="mb-4 text-sm text-muted">{tr("You can see progress, comment, and approve items in the Client Approval column.")}</p>
      <Kanban boardId={board.id} onOpen={open} client />
      {s.docs.some((d) => d.boardId === board.id && d.clientVisible) && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold">{tr("Shared pages")}</h2>
          <div className="grid gap-3 lg:grid-cols-2">
            {s.docs
              .filter((d) => d.boardId === board.id && d.clientVisible)
              .map((d) => (
                <details key={d.id} className="rounded-2xl border border-line bg-surface p-5">
                  <summary className="cursor-pointer font-semibold">{d.title}</summary>
                  <div className="mt-3">
                    <DocView doc={d} />
                  </div>
                </details>
              ))}
          </div>
        </section>
      )}
      <CardModal cardId={openId} onClose={() => open(null)} client />
    </div>
  );
}

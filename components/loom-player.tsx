/** Plays the student's Loom video. The embed link is built on the server from a Loom share or embed link. */
export function LoomPlayer({ embedUrl, title }: { embedUrl: string | null; title: string }) {
  if (!embedUrl) {
    return (
      <div className="flex aspect-video w-full items-center justify-center rounded-lg border border-dashed bg-muted/30 p-6 text-center text-sm text-muted-foreground">
        The video link for this submission could not be found.
      </div>
    );
  }
  return (
    <div className="aspect-video w-full overflow-hidden rounded-lg border bg-black">
      <iframe
        src={embedUrl}
        title={title}
        className="size-full"
        loading="lazy"
        allow="autoplay; fullscreen; picture-in-picture"
        allowFullScreen
      />
    </div>
  );
}

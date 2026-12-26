import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import { fetchPrivateImageBlobUrl } from "@/services/citizenService";
import { cn } from "@/utils/cn";

export function AuthorizedImage({
  downloadUrl,
  alt,
  className,
}: {
  downloadUrl: string;
  alt: string;
  className?: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setFailed(false);

    fetchPrivateImageBlobUrl(downloadUrl)
      .then((url) => {
        objectUrl = url;
        if (active) setBlobUrl(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [downloadUrl]);

  if (failed) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-1 rounded-md border bg-muted/50 p-4 text-xs text-muted-foreground",
          className,
        )}
      >
        <ImageOff className="h-5 w-5" aria-hidden="true" />
        <span>Image unavailable</span>
      </div>
    );
  }

  if (!blobUrl) {
    return <Skeleton className={cn("h-44 w-full", className)} />;
  }

  return <img src={blobUrl} alt={alt} className={cn("rounded-md object-cover", className)} />;
}

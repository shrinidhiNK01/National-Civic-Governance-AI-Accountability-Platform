import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Send, Loader2, Trash2, X } from "lucide-react";
import { aws } from "@/lib/aws";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";

interface Comment {
  id: string;
  report_id: string;
  user_id: string;
  user_name: string;
  text: string;
  created_at: string;
}

export function CommentsDialog({
  reportId,
  commentsCount,
  currentUserId,
  currentUserName,
}: {
  reportId: string;
  commentsCount: number;
  currentUserId: string;
  currentUserName: string;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const queryClient = useQueryClient();

  const { data: comments, isLoading } = useQuery<Comment[]>({
    queryKey: ["comments", reportId],
    queryFn: async () => {
      const { data, error } = await aws.db.getComments(reportId);
      if (error) throw error;
      return data || [];
    },
    enabled: open,
  });

  const postMutation = useMutation({
    mutationFn: async (commentText: string) => {
      const { data, error } = await aws.db.createComment(
        reportId,
        currentUserId,
        currentUserName,
        commentText
      );
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      setText("");
      toast.success("Comment posted!");
      queryClient.invalidateQueries({ queryKey: ["comments", reportId] });
      queryClient.invalidateQueries({ queryKey: ["reports-feed"] });
      queryClient.invalidateQueries({ queryKey: ["admin-reports"] });
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (commentId: string) => {
      const { error } = await aws.db.deleteComment(commentId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Comment deleted");
      queryClient.invalidateQueries({ queryKey: ["comments", reportId] });
      queryClient.invalidateQueries({ queryKey: ["reports-feed"] });
      queryClient.invalidateQueries({ queryKey: ["admin-reports"] });
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    postMutation.mutate(text);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors text-xs text-muted-foreground hover:text-white">
          <MessageCircle className="size-4" />
          <span>Comments ({commentsCount})</span>
        </button>
      </DialogTrigger>

      <DialogContent className="glass-strong border-border/50 sm:max-w-md max-h-[80vh] flex flex-col p-6 rounded-3xl">
        <DialogHeader className="flex flex-row items-center justify-between pb-4 border-b border-white/10">
          <DialogTitle className="font-display text-lg font-bold gradient-text flex items-center gap-2">
            <MessageCircle className="size-5 text-primary" />
            Comments ({commentsCount})
          </DialogTitle>
        </DialogHeader>

        {/* Comments list */}
        <div className="flex-1 overflow-y-auto space-y-4 py-4 pr-1 scrollbar-thin scrollbar-thumb-white/10">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="size-6 animate-spin text-primary" />
            </div>
          ) : !comments || comments.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-xs">
              💬 No comments yet. Start the conversation!
            </div>
          ) : (
            comments.map((c) => (
              <div
                key={c.id}
                className="flex items-start justify-between gap-3 p-3 rounded-2xl bg-white/5 border border-white/5 animate-slide-in"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2 mb-1">
                    <span className="text-xs font-bold text-foreground truncate">
                      {c.user_name}
                    </span>
                    <span className="text-[9px] text-muted-foreground">
                      {formatDistanceToNow(new Date(c.created_at), {
                        addSuffix: true,
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-white/90 leading-relaxed break-words">
                    {c.text}
                  </p>
                </div>

                {c.user_id === currentUserId && (
                  <button
                    onClick={() => deleteMutation.mutate(c.id)}
                    disabled={deleteMutation.isPending}
                    className="text-red-400 hover:text-red-300 p-1 rounded transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        {/* Input form */}
        <form
          onSubmit={handleSubmit}
          className="pt-4 border-t border-white/10 flex gap-2"
        >
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a comment..."
            className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <Button
            type="submit"
            disabled={postMutation.isPending || !text.trim()}
            size="sm"
            className="rounded-xl px-3 flex items-center justify-center"
          >
            {postMutation.isPending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

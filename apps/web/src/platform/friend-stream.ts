import type { StreamHandlers } from "../client/news-stream";

/** Not through `api`: a connection the learner did not ask for must not send them to the login page in the middle of a game. */
export function openFriendStream({ stamp, refused }: StreamHandlers): () => void {
  const source = new EventSource("/api/friends/live");
  source.onmessage = (event: MessageEvent<string>) => stamp(event.data);
  source.onerror = () => {
    if (source.readyState === EventSource.CLOSED) refused();
  };
  return () => source.close();
}

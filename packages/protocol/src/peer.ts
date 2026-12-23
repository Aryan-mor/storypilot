/** The side of a finished handshake that does the work. */
export interface Peer<Incoming> {
  /** The connection is gone, so nothing that was started on it can finish. */
  closed: () => void;
  /** Throws when the message makes no sense, which ends the connection. */
  receive: (message: Incoming) => void;
}

/** Called for every new connection with the way to answer on it. */
export type OnConnected<Incoming, Outgoing> = (send: (message: Outgoing) => void) => Peer<Incoming>;

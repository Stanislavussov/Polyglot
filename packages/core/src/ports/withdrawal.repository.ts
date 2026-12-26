/** A customer's withdrawal from a purchase, as they sent it. One per purchase. */
export interface Withdrawal {
  id: number;
  userId: number;
  paymentId: number;
  name: string;
  email: string;
  /** The sentence the customer confirmed, in their language. */
  statement: string;
  createdAt: Date;
  /** When the confirmation of receipt was mailed. */
  confirmedAt: Date | null;
}

export type CreateWithdrawalInput = Omit<Withdrawal, "id" | "confirmedAt">;

export interface WithdrawalRepository {
  create(input: CreateWithdrawalInput): Promise<Withdrawal>;
  findByPayment(paymentId: number): Promise<Withdrawal | null>;
  /** Withdrawals sent before `before` whose confirmation was never mailed. */
  findUnconfirmed(before: Date): Promise<Withdrawal[]>;
  markConfirmed(id: number, at: Date): Promise<void>;
}

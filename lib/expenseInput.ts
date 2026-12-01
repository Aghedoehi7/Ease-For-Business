export type ExpenseInput = {
  amount: number;
  category: string;
  note: string | null;
  createdAt?: Date;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateExpenseInput(value: unknown) {
  const errors: string[] = [];
  const body = isRecord(value) ? value : {};
  const amount = Number(body.amount);
  const roundedAmount = Math.round(amount * 100) / 100;
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const note = typeof body.note === 'string' ? body.note.trim() : null;
  let createdAt: Date | undefined;

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !Number.isSafeInteger(Math.round(amount * 100)) ||
    roundedAmount <= 0
  ) {
    errors.push('Amount must be a positive number with supported currency precision');
  }

  if (!category) {
    errors.push('Category is required');
  } else if (category.length > 100) {
    errors.push('Category must be 100 characters or fewer');
  }

  if (note && note.length > 1000) {
    errors.push('Note must be 1000 characters or fewer');
  }

  if (body.date !== undefined) {
    if (typeof body.date !== 'string') {
      errors.push('Date must be a valid ISO timestamp');
    } else {
      const parsedDate = new Date(body.date);
      if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString() !== body.date) {
        errors.push('Date must be a valid ISO timestamp');
      } else {
        createdAt = parsedDate;
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    parsed: { amount: roundedAmount, category, note, createdAt } satisfies ExpenseInput,
  } as const;
}

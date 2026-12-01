'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, Pencil, RefreshCw, Trash2, Wallet, X } from 'lucide-react';

interface Expense {
  id: string;
  amount: number;
  category: string;
  note?: string | null;
  createdAt: string;
}

type ExpenseRange = 'all' | 'today' | 'week' | 'month';

const categorySuggestions = [
  'Food & Dining',
  'Transport',
  'Shopping',
  'Bills',
  'Housing',
  'Supplies',
  'Utilities',
  'Other',
];

const categoryColors = ['#4f8df7', '#f7c844', '#f26b64', '#a96be2', '#4cc5a5', '#f49a55'];

function localDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatExpenseDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(date);
}

function currency(value: number) {
  return `₦${value.toFixed(2)}`;
}

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(() => localDateInputValue(new Date()));
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [range, setRange] = useState<ExpenseRange>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);

  const fetchExpenses = useCallback(async () => {
    setFetching(true);
    try {
      const response = await fetch('/api/expenses', { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to load expenses');
      const data: Expense[] = await response.json();
      setExpenses(data);
      setError('');
    } catch (err) {
      console.error(err);
      setError('Unable to load expenses. Please try again.');
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => {
    void fetchExpenses();
  }, [fetchExpenses]);

  const categoryTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const expense of expenses) {
      totals.set(expense.category, (totals.get(expense.category) ?? 0) + expense.amount);
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  const totalSpent = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const now = new Date();
  const monthExpenses = expenses.filter((expense) => {
    const createdAt = new Date(expense.createdAt);
    return createdAt.getFullYear() === now.getFullYear() && createdAt.getMonth() === now.getMonth();
  });
  const monthlyTotal = monthExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const averageExpense = expenses.length ? totalSpent / expenses.length : 0;
  const categoryBreakdown = useMemo(() => {
    const topCategories = categoryTotals.slice(0, 5);
    if (categoryTotals.length > 5) {
      topCategories.push([
        'Other categories',
        categoryTotals.slice(5).reduce((sum, [, value]) => sum + value, 0),
      ]);
    }
    return topCategories.map(([name, value], index) => ({
      name,
      value,
      color: categoryColors[index % categoryColors.length],
      percentage: totalSpent > 0 ? (value / totalSpent) * 100 : 0,
    }));
  }, [categoryTotals, totalSpent]);

  const categoriesForInput = [
    ...new Set([...categorySuggestions, ...expenses.map((expense) => expense.category)]),
  ];

  const filteredExpenses = expenses.filter((expense) => {
    const createdAt = new Date(expense.createdAt);
    if (categoryFilter !== 'all' && expense.category !== categoryFilter) return false;
    if (range === 'today') {
      return createdAt.toDateString() === now.toDateString();
    }
    if (range === 'week') {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - 6);
      return createdAt >= start;
    }
    if (range === 'month') {
      return createdAt.getFullYear() === now.getFullYear() && createdAt.getMonth() === now.getMonth();
    }
    return true;
  });

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a valid amount greater than zero.');
      return;
    }
    if (!category.trim()) {
      setError('Category is required.');
      return;
    }
    if (!date) {
      setError('Please choose an expense date.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(
        editingExpenseId ? `/api/expenses/${editingExpenseId}` : '/api/expenses',
        {
          method: editingExpenseId ? 'PUT' : 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: parsedAmount,
            category: category.trim(),
            note: note.trim(),
            date: new Date(`${date}T12:00:00`).toISOString(),
          }),
        },
      );

      if (!response.ok) {
        const payload = await response.json();
        throw new Error(payload?.error || 'Failed to save expense');
      }

      resetForm();
      await fetchExpenses();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setLoading(false);
    }
  };

  const startEditingExpense = (expense: Expense) => {
    setEditingExpenseId(expense.id);
    setAmount(String(expense.amount));
    setCategory(expense.category);
    setNote(expense.note ?? '');
    setDate(localDateInputValue(new Date(expense.createdAt)));
    setError('');
  };

  const resetForm = () => {
    setEditingExpenseId(null);
    setAmount('');
    setCategory('');
    setNote('');
    setDate(localDateInputValue(new Date()));
    setError('');
  };

  const deleteExpense = async (expense: Expense) => {
    if (!window.confirm(`Delete the ${expense.category} expense of ${currency(expense.amount)}?`)) {
      return;
    }

    try {
      const response = await fetch(`/api/expenses/${expense.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!response.ok) {
        const payload = await response.json();
        throw new Error(payload?.error || 'Failed to delete expense');
      }
      if (editingExpenseId === expense.id) resetForm();
      await fetchExpenses();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Failed to delete expense.');
    }
  };

  const gradientStops = categoryBreakdown.reduce<{ stops: string[]; position: number }>(
    (result, item) => {
      const end = result.position + item.percentage;
      result.stops.push(`${item.color} ${result.position}% ${end}%`);
      return { stops: result.stops, position: end };
    },
    { stops: [], position: 0 },
  ).stops;
  const chartBackground = gradientStops.length
    ? `conic-gradient(${gradientStops.join(', ')})`
    : 'conic-gradient(#334155 0% 100%)';

  return (
    <div className="min-h-screen bg-gray-100 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-7 text-center">
          <div className="flex items-center justify-center gap-3">
            <Wallet className="text-gray-700 dark:text-slate-200" size={34} strokeWidth={2.2} />
            <h1 className="text-3xl font-bold tracking-tight text-gray-900 dark:text-slate-100 sm:text-4xl">
              Expense Tracker
            </h1>
          </div>
          <p className="mt-2 text-sm text-gray-600 dark:text-slate-300 sm:text-base">
            Track your spending, spot your habits, stay on budget
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"
          >
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} aria-label="Dismiss error">
              <X size={18} />
            </button>
          </div>
        )}

        <section aria-label="Expense summary" className="mb-4 grid gap-3 sm:grid-cols-3">
          {[
            {
              label: 'Total Spent',
              value: totalSpent,
              detail: `${expenses.length} recorded ${expenses.length === 1 ? 'expense' : 'expenses'}`,
            },
            {
              label: 'This Month',
              value: monthlyTotal,
              detail: `${monthExpenses.length} ${monthExpenses.length === 1 ? 'expense' : 'expenses'} this month`,
            },
            {
              label: 'Avg. Expense',
              value: averageExpense,
              detail: expenses.length ? 'Across all recorded expenses' : 'No expenses recorded yet',
            },
          ].map((stat) => (
            <article
              key={stat.label}
              className="rounded-xl border border-gray-200 bg-white p-4 shadow-lg dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-medium text-gray-600 dark:text-slate-300">{stat.label}</h2>
                <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600 dark:bg-slate-800 dark:text-slate-300">
                  {stat.label}
                </span>
              </div>
              <p className="mt-1 text-3xl font-bold tracking-tight text-gray-900 dark:text-slate-100">
                {fetching ? '—' : currency(stat.value)}
              </p>
              <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">{stat.detail}</p>
            </article>
          ))}
        </section>

        <div className="grid items-start gap-4 lg:grid-cols-[1.05fr_1fr]">
          <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-lg dark:border-slate-700 dark:bg-slate-900 sm:p-6">
          <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-slate-100">
              {editingExpenseId ? 'Edit Expense' : 'Add Expense'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="expense-amount" className="mb-1 block text-sm text-gray-700 dark:text-slate-200">
                  Amount
                </label>
                <input
                  id="expense-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="Amount"
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 outline-none transition placeholder:text-gray-500 focus:border-orange-500 focus:ring-2 focus:ring-orange-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-orange-400 dark:focus:ring-orange-900/40"
                />
              </div>
              <div>
                <label htmlFor="expense-category" className="mb-1 block text-sm text-gray-700 dark:text-slate-200">
                  Category
                </label>
                <div className="relative">
                  <input
                    id="expense-category"
                    list="expense-category-options"
                    required
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    placeholder="Select or enter a category"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 pr-10 text-gray-900 outline-none transition placeholder:text-gray-500 focus:border-orange-500 focus:ring-2 focus:ring-orange-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-orange-400 dark:focus:ring-orange-900/40"
                  />
                  <datalist id="expense-category-options">
                    {categoriesForInput.map((option) => (
                      <option key={option} value={option} />
                    ))}
                  </datalist>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-slate-400"
                    size={17}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="expense-date" className="mb-1 block text-sm text-gray-700 dark:text-slate-200">
                  Date
                </label>
                <input
                  id="expense-date"
                  type="date"
                  required
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-orange-400 dark:focus:ring-orange-900/40"
                />
              </div>
              <div>
                <label htmlFor="expense-description" className="mb-1 block text-sm text-gray-700 dark:text-slate-200">
                  Description
                </label>
                <textarea
                  id="expense-description"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={2}
                  maxLength={1000}
                  placeholder="Add a note (optional)"
                  className="w-full resize-y rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 outline-none transition placeholder:text-gray-500 focus:border-orange-500 focus:ring-2 focus:ring-orange-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-orange-400 dark:focus:ring-orange-900/40"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-gradient-to-r from-orange-600 to-red-600 px-4 py-2.5 font-medium text-white shadow-md transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? 'Saving…' : editingExpenseId ? 'Update Expense' : 'Add Expense'}
              </button>
              {editingExpenseId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 transition hover:bg-gray-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel edit
                </button>
              )}
            </form>
          </section>

          <div className="space-y-4">
            <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-lg dark:border-slate-700 dark:bg-slate-900 sm:p-6">
              <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-slate-100">Spending by Category</h2>
              {categoryBreakdown.length ? (
                <div className="flex flex-col items-center gap-5 sm:flex-row sm:justify-center">
                  <div
                    role="img"
                    aria-label={`Category breakdown for ${currency(totalSpent)} total spending`}
                    className="relative h-32 w-32 shrink-0 rounded-full"
                    style={{ background: chartBackground }}
                  >
                    <div className="absolute inset-1/4 flex items-center justify-center rounded-full bg-white dark:bg-slate-800">
                      <span className="text-center text-xs font-medium text-gray-600 dark:text-slate-300">
                        {categoryTotals.length}
                        <br />
                        {categoryTotals.length === 1 ? 'category' : 'categories'}
                      </span>
                    </div>
                  </div>
                  <ul className="w-full space-y-2 sm:max-w-xs">
                    {categoryBreakdown.map((item) => (
                      <li key={item.name} className="flex items-center gap-2 text-sm">
                        <span
                          aria-hidden="true"
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="min-w-0 flex-1 truncate text-gray-700 dark:text-slate-200">{item.name}</span>
                        <span className="shrink-0 text-gray-900 dark:text-slate-100">{currency(item.value)}</span>
                        <span className="w-9 shrink-0 text-right text-gray-500 dark:text-slate-400">
                          {Math.round(item.percentage)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="flex min-h-32 items-center justify-center text-sm text-gray-500 dark:text-slate-400">
                  Add expenses to see your category breakdown.
                </div>
              )}
            </section>

            <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-lg dark:border-slate-700 dark:bg-slate-900 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold text-gray-900 dark:text-slate-100">Transactions</h2>
                  <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
                    {filteredExpenses.length} {filteredExpenses.length === 1 ? 'expense' : 'expenses'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="expense-range" className="sr-only">
                    Filter transactions by date
                  </label>
                  <select
                    id="expense-range"
                    value={range}
                    onChange={(event) => setRange(event.target.value as ExpenseRange)}
                    className="rounded-full border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 outline-none focus:border-orange-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-orange-400"
                  >
                    <option value="all">All time</option>
                    <option value="today">Today</option>
                    <option value="week">This week</option>
                    <option value="month">This month</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void fetchExpenses()}
                    disabled={fetching}
                    aria-label="Refresh expenses"
                    className="rounded-full border border-gray-300 p-2 text-gray-600 transition hover:bg-gray-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <RefreshCw size={15} className={fetching ? 'animate-spin' : ''} />
                  </button>
                </div>
              </div>

              {categoryTotals.length > 0 && (
                <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1">
                  {['all', ...categoryTotals.map(([name]) => name)].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setCategoryFilter(value)}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition ${
                        categoryFilter === value
                          ? 'bg-orange-600 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-orange-50 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      {value === 'all' ? 'All categories' : value}
                    </button>
                  ))}
                </div>
              )}

              <div className="max-h-80 divide-y divide-gray-200 overflow-y-auto dark:divide-slate-700/80">
                {fetching ? (
                  <p className="py-8 text-center text-sm text-gray-500 dark:text-slate-400">Loading expenses…</p>
                ) : filteredExpenses.length === 0 ? (
                  <p className="py-8 text-center text-sm text-gray-500 dark:text-slate-400">
                    {expenses.length ? 'No expenses match these filters.' : 'No expenses yet. Add one to get started.'}
                  </p>
                ) : (
                  filteredExpenses.map((expense) => {
                    const colorIndex = categoryTotals.findIndex(([name]) => name === expense.category);
                    return (
                      <article key={expense.id} className="flex items-center gap-3 py-3 first:pt-1">
                        <div
                          aria-hidden="true"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-slate-950"
                          style={{
                            backgroundColor: categoryColors[
                              (colorIndex < 0 ? 0 : colorIndex) % categoryColors.length
                            ],
                          }}
                        >
                          {expense.category.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-gray-900 dark:text-slate-100">
                            {expense.note?.trim() || expense.category}
                          </p>
                          <p className="truncate text-xs text-gray-500 dark:text-slate-400">
                            {expense.category} · {formatExpenseDate(expense.createdAt)}
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-medium text-gray-900 dark:text-slate-100">
                          {currency(expense.amount)}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditingExpense(expense)}
                            aria-label={`Edit ${expense.category} expense`}
                            className="rounded p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteExpense(expense)}
                            aria-label={`Delete ${expense.category} expense`}
                            className="rounded p-1.5 text-gray-500 transition hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

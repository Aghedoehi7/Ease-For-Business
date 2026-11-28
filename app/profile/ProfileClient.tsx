'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Save, User } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useInventoryStore } from '@/store/inventoryStore';

type Profile = {
  id: string;
  email: string;
  name: string | null;
  businessName: string | null;
};

const inputClassName =
  'mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100';

export default function ProfileClient() {
  const router = useRouter();
  const setUser = useAuthStore((state) => state.setUser);
  const setSessionToken = useAuthStore((state) => state.setSessionToken);
  const clearCart = useCartStore.setState;
  const clearInventory = useInventoryStore.setState;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      try {
        const response = await fetch('/api/auth/profile', {
          credentials: 'include',
          cache: 'no-store',
        });
        const data = await response.json();

        if (response.status === 401) {
          router.replace('/auth/signin?accountDeleted=true');
          return;
        }
        if (!response.ok) {
          throw new Error(data.error || 'Unable to load your profile.');
        }

        if (active) {
          const user = data.user as Profile;
          setProfile(user);
          setName(user.name || '');
          setEmail(user.email);
          setBusinessName(user.businessName || '');
        }
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load your profile.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, [router]);

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!currentPassword) {
      setError('Enter your current password to save changes.');
      return;
    }
    if ((newPassword || confirmPassword) && newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch('/api/auth/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          businessName,
          currentPassword,
          ...(newPassword ? { newPassword } : {}),
        }),
      });
      const data = await response.json();

      if (response.status === 401) {
        router.replace('/auth/signin');
        return;
      }
      if (!response.ok) {
        throw new Error(data.error || 'Unable to update your profile.');
      }

      const updatedProfile = data.user as Profile;
      setProfile(updatedProfile);
      setName(updatedProfile.name || '');
      setEmail(updatedProfile.email);
      setBusinessName(updatedProfile.businessName || '');
      setUser({
        id: updatedProfile.id,
        email: updatedProfile.email,
        name: updatedProfile.name || updatedProfile.email.split('@')[0],
        businessName: updatedProfile.businessName || 'My Business',
      });
      setSessionToken(data.token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess('Your profile has been updated.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to update your profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setError('');
    setSuccess('');
    if (deleteConfirmation !== 'DELETE') {
      setError('Type DELETE to confirm account deletion.');
      return;
    }
    if (!deletePassword) {
      setError('Enter your current password to delete your account.');
      return;
    }

    setDeleting(true);
    try {
      const response = await fetch('/api/auth/profile', {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: deletePassword }),
      });
      const data = await response.json();

      if (response.status === 401) {
        setUser(null);
        setSessionToken(null);
        clearCart({ items: [], loading: false });
        clearInventory({ products: [], loading: false, error: null });
        router.replace('/auth/signin');
        return;
      }
      if (!response.ok) {
        throw new Error(data.error || 'Unable to delete your account.');
      }

      setUser(null);
      setSessionToken(null);
      clearCart({ items: [], loading: false });
      clearInventory({ products: [], loading: false, error: null });
      router.replace('/auth/signin?accountDeleted=true');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete your account.');
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-gray-600">Loading your profile...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto my-12 max-w-3xl rounded-xl border border-red-200 bg-red-50 p-6 text-red-800">
        {error || 'Unable to load your profile.'}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="rounded-2xl bg-gradient-to-r from-orange-600 to-red-600 p-8 text-white shadow-lg">
          <div className="flex items-center gap-4">
            <div className="rounded-full bg-white/20 p-3">
              <User size={30} />
            </div>
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-orange-100">Account profile</p>
              <h1 className="mt-1 text-3xl font-bold">{profile.name || profile.email}</h1>
              <p className="mt-1 text-orange-100">{profile.email}</p>
            </div>
          </div>
        </header>

        <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-bold text-gray-900">Profile and credentials</h2>
          <p className="mt-2 text-sm text-gray-600">
            Update your name, email, business name, or password. Your current password is required to save changes.
          </p>

          {error && (
            <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          )}
          {success && (
            <p role="status" className="mt-5 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
              {success}
            </p>
          )}

          <form onSubmit={handleSave} className="mt-6 space-y-5">
            <label className="block text-sm font-medium text-gray-700">
              Your name
              <input className={inputClassName} value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              Email address
              <input className={inputClassName} type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              Business name
              <input className={inputClassName} value={businessName} onChange={(event) => setBusinessName(event.target.value)} required maxLength={150} />
            </label>
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium text-gray-700">
                New password <span className="font-normal text-gray-500">(optional)</span>
                <input className={inputClassName} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Confirm new password
                <input className={inputClassName} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={8} />
              </label>
            </div>
            <label className="block text-sm font-medium text-gray-700">
              Current password
              <input className={inputClassName} type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
            </label>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-5 py-3 font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60">
              <Save size={18} />
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-red-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-1 shrink-0 text-red-600" size={22} />
            <div className="flex-1">
              <h2 className="text-xl font-bold text-red-800">Delete account</h2>
              <p className="mt-2 text-sm text-gray-600">
                This permanently deletes your account and its products, sales, expenses, and chat history. This cannot be undone.
              </p>

              {!deleteOpen ? (
                <button type="button" onClick={() => { setError(''); setDeleteOpen(true); }} className="mt-5 rounded-lg border border-red-600 px-4 py-2 font-semibold text-red-700 transition hover:bg-red-50">
                  Delete my account
                </button>
              ) : (
                <div className="mt-5 space-y-4 rounded-xl border border-red-200 bg-red-50 p-4">
                  <p className="text-sm font-medium text-red-900">
                    Type <strong>DELETE</strong> and enter your password to permanently remove this account.
                  </p>
                  <label className="block text-sm font-medium text-gray-700">
                    Confirmation
                    <input className={inputClassName} value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} autoComplete="off" />
                  </label>
                  <label className="block text-sm font-medium text-gray-700">
                    Current password
                    <input className={inputClassName} type="password" autoComplete="current-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} />
                  </label>
                  <div className="flex flex-wrap gap-3">
                    <button type="button" onClick={() => { setDeleteOpen(false); setDeleteConfirmation(''); setDeletePassword(''); setError(''); }} disabled={deleting} className="rounded-lg border border-gray-300 px-4 py-2 font-semibold text-gray-700 hover:bg-white disabled:opacity-60">
                      Cancel
                    </button>
                    <button type="button" onClick={handleDelete} disabled={deleting} className="rounded-lg bg-red-700 px-4 py-2 font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60">
                      {deleting ? 'Deleting account...' : 'Permanently delete account'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { accountAPI } from '../services/api';
import { Button } from './ui/button';

interface AccountPanelProps {
  onClose: () => void;
}

export default function AccountPanel({ onClose }: AccountPanelProps) {
  const [docs, setDocs] = useState<Array<{ id: string; title: string; content: string; savedAt: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    setLoading(true);
    const list = await accountAPI.listDocuments();
    setDocs(list.reverse());
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async (id: string) => {
    await accountAPI.deleteDocumentLocal(id);
    setDocs((s) => s.filter(d => d.id !== id));
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res: any = await accountAPI.changePassword(oldPassword, newPassword);
    if (res.ok) {
      setMsg('Password changed successfully (mock).');
      setOldPassword(''); setNewPassword('');
    } else {
      setMsg('Failed to change password.');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-start justify-center p-6 z-50">
      <div className="bg-white rounded-2xl shadow-xl max-w-3xl w-full p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">My Account</h3>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Close</Button>
          </div>
        </div>

        <section className="mb-6">
          <h4 className="font-medium mb-2">Past uploads & feedback</h4>
          {loading && <div className="text-sm text-muted-foreground">Loading…</div>}
          {!loading && docs.length === 0 && <div className="text-sm text-muted-foreground">No saved uploads yet.</div>}
          <div className="space-y-3">
            {docs.map((d) => (
              <div key={d.id} className="p-3 border rounded-md flex items-start justify-between">
                <div>
                  <div className="font-medium">{d.title}</div>
                  <div className="text-xs text-muted-foreground">{new Date(d.savedAt).toLocaleString()}</div>
                  <div className="mt-2 text-sm max-h-24 overflow-auto text-gray-700">{d.content}</div>
                </div>
                <div className="flex flex-col gap-2 ml-4">
                  <Button variant="ghost" onClick={() => navigator.clipboard.writeText(d.content)}>Copy</Button>
                  <Button variant="destructive" onClick={() => handleDelete(d.id)}>Delete</Button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h4 className="font-medium mb-2">Change password</h4>
          <form onSubmit={handleChangePassword} className="space-y-3 max-w-md">
            <input type="password" placeholder="Current password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} className="w-full px-3 py-2 border rounded" />
            <input type="password" placeholder="New password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3 py-2 border rounded" />
            <div className="flex items-center gap-2">
              <Button type="submit">Change password</Button>
              <Button variant="ghost" onClick={() => { setOldPassword(''); setNewPassword(''); setMsg(''); }}>Reset</Button>
            </div>
            {msg && <div className="text-sm text-muted-foreground">{msg}</div>}
          </form>
        </section>
      </div>
    </div>
  );
}

import React, { useMemo, useState, useEffect } from 'react';
import { Button } from './ui/button';
import backgroundImage from './unbiasBackground.png';
import butterflyLogo from './butterflyLogo.png';
import { documentsAPI } from '../services/api';
import { StoredDocument, StoredFolder } from '../types/documents';

interface MyDocumentsProps {
  onBack: () => void;
  onOpenDocument: (doc: StoredDocument) => void;
}

export function MyDocuments({ onBack, onOpenDocument }: MyDocumentsProps) {
  const [folders, setFolders] = useState<StoredFolder[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    documentsAPI.listFolders().then((list) => {
      if (!mounted) return;
      setFolders(list);
      if (list.length) setActiveFolderId(list[0].id);
    });
    return () => { mounted = false; };
  }, []);

  const handleNewFolder = async () => {
    const name = window.prompt('New folder name');
    if (!name || !name.trim()) return;
    const trimmed = name.trim();
    const next = await documentsAPI.createFolder(trimmed);
    const refreshed = await documentsAPI.listFolders();
    setFolders(refreshed);
    setActiveFolderId(next.id);
  };

  const activeFolder = useMemo(
    () => folders.find((folder) => folder.id === activeFolderId) ?? null,
    [activeFolderId, folders],
  );

  return (
    <div
      className="min-h-screen bg-cover bg-center bg-no-repeat bg-fixed text-foreground"
      style={{ backgroundImage: `url(${backgroundImage})`, backgroundPosition: '50% 35%' }}
    >
      <header className="max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl">
            <img src={butterflyLogo} alt="Unbias logo" className="h-7 w-7 object-contain" />
          </div>
          <div>
            <div className="text-xl font-serif">unbias.</div>
            <div className="text-xs text-muted-foreground">My Documents</div>
          </div>
        </div>
        <Button variant="outline" className="rounded-full" onClick={onBack}>
          Back to Dashboard
        </Button>
      </header>

      <main className="max-w-6xl mx-auto px-6 pb-12">
        <div className="rounded-3xl bg-white/90 p-6 shadow-[0_6px_16px_rgba(15,23,42,0.08)] border border-pink-50">
          <div className="flex flex-col md:flex-row gap-6">
            <aside className="md:w-64">
              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground font-semibold">Folders</div>
              <div className="mt-4 flex flex-col gap-2">
                {folders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-gray-200 p-4 text-sm text-muted-foreground">
                    No folders yet.
                  </div>
                ) : (
                  folders.map((folder) => (
                    <button
                      key={folder.id}
                      onClick={() => setActiveFolderId(folder.id)}
                      className={`rounded-2xl px-4 py-3 text-left text-sm transition ${
                        activeFolderId === folder.id
                          ? 'bg-primary/15 text-foreground'
                          : 'bg-white/70 hover:bg-white'
                      }`}
                    >
                      <div className="font-medium">{folder.name}</div>
                      <div className="text-xs text-muted-foreground">{folder.documents.length} files</div>
                    </button>
                  ))
                )}
              </div>
            </aside>

            <section className="flex-1">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground font-semibold">Browse</div>
                  <div className="text-2xl font-serif mt-2">{activeFolder ? activeFolder.name : 'No folder selected'}</div>
                </div>
                <Button variant="outline" className="rounded-full" onClick={handleNewFolder}>New Folder</Button>
              </div>

              <div className="mt-6 space-y-3">
                {!activeFolder ? (
                  <div className="rounded-2xl border border-dashed border-gray-200 p-8 text-center text-sm text-muted-foreground">
                    Create a folder to start organizing your documents.
                  </div>
                ) : activeFolder.documents.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-gray-200 p-8 text-center text-sm text-muted-foreground">
                    Empty folder.
                  </div>
                ) : (
                  activeFolder.documents.map((doc) => (
                    <button
                      type="button"
                      key={doc.id}
                      onClick={() => onOpenDocument(doc)}
                      className="flex w-full items-center justify-between rounded-2xl bg-white/80 px-4 py-3 border border-gray-100 text-left hover:bg-white"
                    >
                      <div>
                        <div className="font-medium text-sm">{doc.name}</div>
                        <div className="text-xs text-muted-foreground">Updated {doc.updatedAt}</div>
                      </div>
                      <div className="text-xs text-muted-foreground">{doc.size}</div>
                    </button>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

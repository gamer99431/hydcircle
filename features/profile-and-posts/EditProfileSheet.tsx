'use client';

import { useEffect, useState } from 'react';
import UserAvatar from '@/components/UserAvatar';
import { uploadHydCircleMedia, validateMediaFile } from '@/lib/media';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';
import { GlassSheet } from './GlassSheet';

interface Props {
  profile: Profile;
  isLocalPreview?: boolean;
  onSave: (profile: Profile) => void;
  onClose: () => void;
}

export function EditProfileSheet({ profile, isLocalPreview, onSave, onClose }: Props) {
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [avatar, setAvatar] = useState<{ file: File; preview: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => {
    if (avatar) URL.revokeObjectURL(avatar.preview);
  }, [avatar]);

  function selectFile(file?: File) {
    if (!file) return;
    const check = validateMediaFile(file, file.name);
    if (!check.ok || !check.contentType.startsWith('image/')) {
      setError('Choose a valid photo.');
      return;
    }
    setError('');
    setAvatar({ file, preview: URL.createObjectURL(file) });
  }

  async function save() {
    if (busy) return;
    const handle = username.trim().toLowerCase().replace(/^@/, '');
    if (!/^[a-z0-9_]{3,24}$/.test(handle)) {
      return setError('Use 3–24 letters, numbers or underscores.');
    }
    setBusy(true);
    setError('');
    try {
      const changes = { username: handle, bio: bio.trim(), avatar_url: profile.avatar_url };
      if (avatar) {
        changes.avatar_url = isLocalPreview
          ? URL.createObjectURL(avatar.file)
          : (await uploadHydCircleMedia({
              file: avatar.file, filename: avatar.file.name, folder: 'avatars',
              userId: profile.id, compressMaxDim: 768,
            })).url;
      }
      if (isLocalPreview) {
        onSave({ ...profile, ...changes });
      } else {
        const { data, error } = await supabase.from('profiles').update(changes)
          .eq('id', profile.id).select('*').single();
        if (error) throw error;
        onSave(data);
      }
      onClose();
    } catch (reason) {
      setBusy(false);
      setError((reason as { code?: string }).code === '23505'
        ? 'That username is taken.' : 'Could not save your profile. Try again.');
    }
  }

  return (
    <GlassSheet label="Edit profile" onClose={() => { if (!busy) onClose(); }}>
      <form onSubmit={event => { event.preventDefault(); void save(); }}>
        <fieldset disabled={busy} className="space-y-4">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center text-sm">
            <button type="button" onClick={onClose} className="min-h-10 justify-self-start text-white/70">Cancel</button>
            <h2 className="font-semibold">Edit profile</h2>
            <button type="submit" className="justify-self-end rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black">{busy ? 'Saving…' : 'Save'}</button>
          </div>
          <label className="mx-auto flex w-fit cursor-pointer flex-col items-center gap-2 text-xs font-semibold focus-within:underline">
            <UserAvatar size="xl" avatarUrl={avatar?.preview ?? profile.avatar_url} username={profile.username} avatarIcon={profile.avatar_icon} />
            Change photo
            <input className="sr-only" type="file" accept="image/*" onChange={event => {
              selectFile(event.target.files?.[0]);
              event.target.value = '';
            }} />
          </label>
          <label className="flex items-center rounded-xl bg-white/[0.06] px-3">
            <span className="text-white/60">@</span>
            <input aria-label="Username" maxLength={24} autoCapitalize="none" spellCheck={false}
              className="min-h-11 min-w-0 flex-1 bg-transparent outline-none"
              value={username} onChange={event => setUsername(event.target.value)} />
          </label>
          <textarea aria-label="Bio" placeholder="Bio" rows={3} maxLength={160}
            value={bio} onChange={event => setBio(event.target.value)}
            className="w-full resize-none rounded-xl bg-white/[0.06] p-3 text-base outline-white/30" />
          {error && <p role="alert" className="text-sm text-white/80">{error}</p>}
        </fieldset>
      </form>
    </GlassSheet>
  );
}

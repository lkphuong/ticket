import type { Viewer } from '../domain/ticket.ts'
import type { DirectoryMember } from './apiClient.ts'

// Finds the profile picture of a comment author by name; the viewer's own session wins because the directory is loaded once and goes stale after an upload
export function findAvatarAttachmentId(
  authorName: string,
  members: readonly Pick<DirectoryMember, 'name' | 'avatarAttachmentId'>[],
  viewer: Pick<Viewer, 'name' | 'avatarAttachmentId'>,
): string | undefined {
  if (authorName === viewer.name) return viewer.avatarAttachmentId
  return members.find((member) => member.name === authorName)?.avatarAttachmentId
}

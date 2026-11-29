import { describe, expect, it } from 'vitest'
import { findAvatarAttachmentId } from './memberAvatar.ts'

const members = [
  { name: 'An', avatarAttachmentId: 'directory-an' },
  { name: 'Bình', avatarAttachmentId: undefined },
]

describe('findAvatarAttachmentId', () => {
  it('should_return_the_directory_picture_when_author_is_another_member', () => {
    expect(findAvatarAttachmentId('An', members, { name: 'Chi' })).toBe('directory-an')
  })

  it('should_prefer_the_session_picture_when_author_is_the_viewer', () => {
    expect(findAvatarAttachmentId('An', members, { name: 'An', avatarAttachmentId: 'fresh-an' })).toBe('fresh-an')
  })

  it('should_return_undefined_when_author_has_no_picture', () => {
    expect(findAvatarAttachmentId('Bình', members, { name: 'Chi' })).toBeUndefined()
  })

  it('should_return_undefined_when_author_is_not_in_the_directory', () => {
    expect(findAvatarAttachmentId('Dũng', members, { name: 'Chi' })).toBeUndefined()
  })
})

import { describe, expect, it } from 'vitest';
import { cleanLink, linkLabel, safeHref } from '../src/utils/links';

describe('cleanLink', () => {
  it('keeps a normal link', () => {
    expect(cleanLink('https://photos.app.goo.gl/AbCdEf123')).toBe('https://photos.app.goo.gl/AbCdEf123');
    expect(cleanLink('https://share.icloud.com/photos/0abc_def')).toBe('https://share.icloud.com/photos/0abc_def');
  });
  it('trims and adds https:// when the scheme is missing', () => {
    expect(cleanLink('  photos.app.goo.gl/AbCdEf  ')).toBe('https://photos.app.goo.gl/AbCdEf');
    expect(cleanLink('//photos.google.com/share/x')).toBe('https://photos.google.com/share/x');
  });
  it('treats nothing as empty (clears the field)', () => {
    expect(cleanLink('')).toBe('');
    expect(cleanLink('   ')).toBe('');
    expect(cleanLink(null)).toBe('');
    expect(cleanLink(undefined)).toBe('');
  });
  it('rejects anything that is not a web link', () => {
    expect(cleanLink('javascript:alert(1)')).toBeNull();
    expect(cleanLink('JAVASCRIPT:alert(1)')).toBeNull();
    expect(cleanLink('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(cleanLink('file:///etc/passwd')).toBeNull();
    expect(cleanLink('mailto:a@b.c')).toBeNull();
    expect(cleanLink('ftp://example.com/x')).toBeNull();
    expect(cleanLink('my holiday photos')).toBeNull();
    expect(cleanLink('localhost')).toBeNull();
    expect(cleanLink('https://')).toBeNull();
    expect(cleanLink('http:')).toBeNull();
  });
  it('rejects a link that is too long', () => {
    expect(cleanLink('https://example.com/' + 'a'.repeat(2000))).toBeNull();
  });
});

describe('safeHref', () => {
  it('passes safe links and drops everything else', () => {
    expect(safeHref('https://photos.app.goo.gl/x1')).toBe('https://photos.app.goo.gl/x1');
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('')).toBeNull();
    expect(safeHref(null)).toBeNull();
    expect(safeHref(undefined)).toBeNull();
  });
});

describe('linkLabel', () => {
  it('names Google Photos and Apple Photos', () => {
    expect(linkLabel('https://photos.app.goo.gl/AbCdEf')).toBe('Google Photos');
    expect(linkLabel('https://photos.google.com/share/AF1Q')).toBe('Google Photos');
    expect(linkLabel('https://share.icloud.com/photos/0abc')).toBe('Apple Photos');
    expect(linkLabel('https://www.icloud.com/sharedalbum/#B0aB')).toBe('Apple Photos');
  });
  it('falls back to iCloud, then to the site name', () => {
    expect(linkLabel('https://www.icloud.com/drive/x')).toBe('iCloud');
    expect(linkLabel('https://www.flickr.com/photos/me/albums/1')).toBe('flickr.com');
    expect(linkLabel('https://www.dropbox.com/sh/abc')).toBe('dropbox.com');
  });
  it('does not throw on junk', () => {
    expect(linkLabel('not a url')).toBe('Link');
  });
});

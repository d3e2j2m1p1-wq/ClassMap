// The new ClassMap Notes: what each kind of note is called, and a note's name when it has none
import { t } from './i18n.js';
export const KIND_NAME = { page: 'Page', list: 'List', board: 'Board' };
export const kindName = n => t(KIND_NAME[n?.kind] || 'Page');
export const untitled = n => ({ page: t('Untitled page'), list: t('Untitled list'), board: t('Untitled board') }[n?.kind] || t('Untitled'));
export const noteName = n => n?.title || untitled(n);

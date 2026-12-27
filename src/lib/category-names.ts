/**
 * The server calls one category `garbage`, the website calls it
 * `garbage_waste`. Every category that comes in or goes out passes through one
 * of these two functions; all other names are the same on both sides.
 */
import { ReportCategory } from '@/types/report';

export const fromServerCategory = (name: string) =>
  (name === 'garbage' ? 'garbage_waste' : name) as ReportCategory;

export const toServerCategory = (name: string) => (name === 'garbage_waste' ? 'garbage' : name);

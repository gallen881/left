// See https://svelte.dev/docs/kit/types#app.d.ts
import type { Admin } from '#lib/server/auth.ts';

declare global {
	namespace App {
		interface Locals {
			/** The administrator who is logged in; null for visitors */
			admin: Admin | null;
		}
		interface PageState {
			/** Whether the home page shows the whole desk or the board close-up (shallow routing) */
			view?: 'desk' | 'board';
			/** On a small screen: come close to this thing on the desk, and to what is around it */
			close?: string;
		}
	}
}

export {};

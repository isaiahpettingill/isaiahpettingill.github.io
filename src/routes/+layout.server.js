import navigation from '../../content/navigation.json';
import { validateNavigation } from '#lib/content/navigation.js';

export const load = () => ({ navigation: validateNavigation(navigation) });

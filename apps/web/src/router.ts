import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import HomeView from './views/HomeView.vue'

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: HomeView, meta: { title: 'nav.home' } },
  { path: '/games', component: () => import('./views/GamesView.vue'), meta: { title: 'nav.games' } },
  { path: '/games/:id', component: () => import('./views/ReviewView.vue'), meta: { title: 'nav.games' } },
  { path: '/analysis', component: () => import('./views/AnalysisView.vue'), meta: { title: 'nav.analysis' } },
  { path: '/learn', component: () => import('./views/AcademyView.vue'), meta: { title: 'nav.learn' } },
  { path: '/learn/:id', component: () => import('./views/LessonView.vue'), meta: { title: 'nav.learn' } },
  { path: '/play', component: () => import('./views/PlayView.vue'), meta: { title: 'nav.play' } },
  { path: '/endgames', component: () => import('./views/EndgamesView.vue'), meta: { title: 'nav.endgames' } },
  { path: '/endgames/:id', component: () => import('./views/EndgameView.vue'), meta: { title: 'nav.endgames' } },
  { path: '/openings', component: () => import('./views/OpeningsView.vue'), meta: { title: 'nav.openings' } },
  { path: '/openings/review', component: () => import('./views/OpeningReviewView.vue'), meta: { title: 'nav.openings' } },
  { path: '/openings/:id', component: () => import('./views/OpeningView.vue'), meta: { title: 'nav.openings' } },
  { path: '/models', component: () => import('./views/ModelsView.vue'), meta: { title: 'nav.models' } },
  { path: '/models/:id', component: () => import('./views/ModelView.vue'), meta: { title: 'nav.models' } },
  { path: '/puzzles', component: () => import('./views/PuzzlesView.vue'), meta: { title: 'nav.puzzles' } },
  { path: '/puzzles/train', component: () => import('./views/PuzzleTrainView.vue'), meta: { title: 'nav.puzzles' } },
  { path: '/puzzles/review', component: () => import('./views/PuzzleTrainView.vue'), props: { review: true }, meta: { title: 'nav.puzzles' } },
  { path: '/puzzles/rush', component: () => import('./views/PuzzleRushView.vue'), meta: { title: 'nav.puzzles' } },
  { path: '/welcome', component: () => import('./views/WelcomeView.vue'), meta: { title: 'nav.home' } },
  { path: '/insights', component: () => import('./views/InsightsView.vue'), meta: { title: 'nav.insights' } },
  { path: '/profile', component: () => import('./views/ProfileView.vue'), meta: { title: 'nav.profile' } },
  { path: '/tools', component: () => import('./views/ToolsView.vue'), meta: { title: 'nav.tools' } },
  { path: '/tools/coordinates', component: () => import('./views/CoordinatesView.vue'), meta: { title: 'tools.coordinates' } },
  { path: '/tools/vision', component: () => import('./views/VisionView.vue'), meta: { title: 'tools.vision' } },
  { path: '/tools/editor', component: () => import('./views/EditorView.vue'), meta: { title: 'tools.editor' } },
  { path: '/tools/clock', component: () => import('./views/ClockView.vue'), meta: { title: 'tools.clock' } },
  { path: '/tools/elo', component: () => import('./views/EloView.vue'), meta: { title: 'tools.elo' } },
  { path: '/tools/glossary', component: () => import('./views/GlossaryView.vue'), meta: { title: 'tools.glossary' } },
  { path: '/about', component: () => import('./views/AboutView.vue'), meta: { title: 'nav.about' } },
  { path: '/settings', component: () => import('./views/SettingsView.vue'), meta: { title: 'nav.settings' } },
  { path: '/:rest(.*)*', name: 'missing', component: () => import('./views/MissingView.vue') },
]

// Hash URLs work on any static host and inside the desktop app.
export const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
})

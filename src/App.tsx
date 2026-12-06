import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Editor } from './pages/Editor';
import { Home } from './pages/Home';
import { useStore } from './store/store';
import { ConfirmHost, Toasts } from './ui/overlay';

// Hash routes keep the app working from any folder or GitHub Pages path: #/ and #/r/<id>
function readRoute() {
  const h = window.location.hash.replace(/^#/, '') || '/';
  const m = /^\/r\/([\w-]+)/.exec(h);
  return m ? { page: 'editor' as const, id: m[1] } : { page: 'home' as const, id: '' };
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const init = useStore((s) => s.init);

  useEffect(() => {
    init();
    const on = () => {
      setRoute(readRoute());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, [init]);

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait">
        <motion.div
          key={route.page + route.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          {route.page === 'editor' ? <Editor id={route.id} /> : <Home />}
        </motion.div>
      </AnimatePresence>
      <Toasts />
      <ConfirmHost />
    </MotionConfig>
  );
}

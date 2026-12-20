import { Head } from "vite-react-ssg";

// Google Analytics 4. Renders nothing unless VITE_GA_ID is set, so dev/local
// stays clean and it's opt-in. Set VITE_GA_ID=G-XXXXXXX in the frontend env.
export function Analytics() {
  const id = import.meta.env.VITE_GA_ID;
  if (!id) return null;
  return (
    <Head>
      <script async src={`https://www.googletagmanager.com/gtag/js?id=${id}`}></script>
      <script>{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${id}');`}</script>
    </Head>
  );
}

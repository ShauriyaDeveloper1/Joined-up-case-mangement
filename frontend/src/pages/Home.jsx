import { useEffect } from "react";
import { OrbitHero } from "../components/ui/orbit-cards-hero";
import { useAuth } from "../context/AuthContext";

export default function Home() {
  const { user } = useAuth();

  useEffect(() => {
    document.title = "OneStory — University student support";
  }, []);

  return <OrbitHero signedIn={Boolean(user)} />;
}

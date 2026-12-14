import { useEffect } from "react";
import { Link } from "react-router-dom";
import { EmptyState } from "../components/ui";

export default function NotFound() {
  useEffect(() => {
    document.title = "Page not found · OneStory";
  }, []);

  return (
    <div className="mx-auto max-w-lg py-10">
      <EmptyState
        icon=""
        title="Page not found"
        description="That page doesn't exist in OneStory."
        action={
          <Link to="/dashboard" className="btn-primary">
            Back to dashboard
          </Link>
        }
      />
    </div>
  );
}

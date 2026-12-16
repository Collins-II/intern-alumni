export default function Loading() {
  return <div className="page-loader" role="status" aria-live="polite">
    <span className="loader-mark" aria-hidden="true">i<span>.</span></span>
    <span className="loader-spinner" aria-hidden="true" />
    <strong>Loading your next chapter</strong>
    <span>Just a moment...</span>
  </div>;
}

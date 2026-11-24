export function FormMessage({
  error,
  success,
}: {
  error?: string;
  success?: string;
}) {
  return (
    <p aria-live="polite" className="text-sm">
      {error ? (
        <span className="text-red-700 dark:text-red-400">{error}</span>
      ) : (
        success
      )}
    </p>
  );
}

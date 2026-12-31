export function UtcTime({ value }: { value: string }) {
  return (
    <time dateTime={value} title={value} className="tabular-nums">
      {value.replace('T', ' ').replace(/Z$/, '')}
    </time>
  );
}

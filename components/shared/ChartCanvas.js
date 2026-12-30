import { useEffect, useRef } from 'react';

export default function ChartCanvas({ id, config }) {
  const ref = useRef(null);
  useEffect(() => {
    const chart = new Chart(ref.current, config);
    return () => chart.destroy();
  }, [config]);
  return <canvas id={id} ref={ref} />;
}

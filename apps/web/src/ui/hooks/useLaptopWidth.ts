import { useEffect, useState } from 'react';
import { isLaptopWidth } from '../../logic/landing';

function readWidth(): number {
  return typeof window === 'undefined' ? 0 : window.innerWidth;
}

/** True while the window is laptop width (900 px and wider). Follows resizes. */
export function useLaptopWidth(): boolean {
  const [laptop, setLaptop] = useState<boolean>(() => isLaptopWidth(readWidth()));
  useEffect(() => {
    const update = (): void => setLaptop(isLaptopWidth(readWidth()));
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return laptop;
}

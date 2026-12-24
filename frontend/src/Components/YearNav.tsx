import { Button } from '@/Components/Form/Button';
import { listedYears } from '@/lib/listedYears';
import type { Route } from 'next';
import Link from 'next/link';

/** Row of year buttons linking to `${basePath}/${year}`. */
export const YearNav = ({
  basePath
}: {
  basePath: '/presenter-list' | '/presentation-list';
}) => {
  return (
    <div className='flex flex-row space-x-4 py-2'>
      {listedYears.map((y) => {
        return (
          <Link key={y} href={`${basePath}/${y}` as Route} prefetch={true}>
            <Button type='button'>{y}</Button>
          </Link>
        );
      })}
    </div>
  );
};

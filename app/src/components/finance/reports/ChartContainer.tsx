import React, { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

interface ChartContainerProps {
  title: string;
  children: ReactNode;
  loading?: boolean;
  subtitle?: string;
  action?: ReactNode;
}

const ChartContainer: React.FC<ChartContainerProps> = ({
  title,
  children,
  loading = false,
  subtitle,
  action
}) => {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
      <div className="flex items-start justify-between mb-4 sm:mb-6">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
          {subtitle && <p className="text-sm text-gray-600 mt-1">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="animate-spin text-gray-400" size={40} />
        </div>
      ) : (
        <div>{children}</div>
      )}
    </div>
  );
};

export default ChartContainer;

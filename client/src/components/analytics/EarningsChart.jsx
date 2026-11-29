import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import Card from '../common/Card';
import { formatCurrency } from '../../utils/formatters';

export default function EarningsChart({ data = [], title = 'Daily Earnings' }) {
  return (
    <Card padding="p-4">
      <h3 className="text-sm font-bold text-text-primary mb-3">{title}</h3>
      {data.length === 0 ? (
        <div className="h-44 flex items-center justify-center text-sm text-text-muted">
          No earnings data for this period
        </div>
      ) : (
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F0F0F0" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#666666' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#666666' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                formatter={(val) => [formatCurrency(val), 'Earnings']}
                contentStyle={{
                  borderRadius: '10px',
                  border: '1px solid #E0E0E0',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="earnings" fill="#4CAF50" radius={[6, 6, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

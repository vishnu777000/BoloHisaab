import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Building2, IndianRupee, Calendar, CheckCircle2, Clock } from 'lucide-react';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import paymentService from '../services/paymentService';
import { formatCurrency, formatDateLong } from '../utils/formatters';

export default function PaymentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    paymentService
      .getPayment(id)
      .then((res) => setPayment(res))
      .catch((err) => setError(err?.message || 'Could not load payment'))
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <PageContainer showNav={false} noPadding>
      <Header title="Payment Details" showBack />
      <div className="p-4 space-y-4">
        {loading ? (
          <LoadingSpinner />
        ) : error ? (
          <ErrorMessage message={error} />
        ) : payment ? (
          <>
            <Card className="bg-primary-50/60 border-primary-100 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-text-primary">Payment Acknowledgement</h2>
                <Badge variant={payment.verification_status}>
                  {payment.verification_status === 'employer_confirmed'
                    ? 'Acknowledged'
                    : 'Worker Reported'}
                </Badge>
              </div>

              <div className="flex items-center gap-3">
                <Building2 className="w-5 h-5 text-primary-700" />
                <div>
                  <p className="text-xs text-text-muted">Employer</p>
                  <p className="text-sm font-semibold text-text-primary">
                    {payment.employer_name || 'Direct / Unspecified'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <IndianRupee className="w-5 h-5 text-primary-700" />
                <div>
                  <p className="text-xs text-text-muted">Amount</p>
                  <p className="text-lg font-bold text-text-primary">
                    {formatCurrency(payment.amount)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Calendar className="w-5 h-5 text-primary-700" />
                <div>
                  <p className="text-xs text-text-muted">Date</p>
                  <p className="text-sm font-semibold text-text-primary">
                    {formatDateLong(payment.payment_date)}
                  </p>
                </div>
              </div>
            </Card>

            <Card className="flex flex-col items-center text-center py-5">
              {payment.verification_status === 'employer_confirmed' ? (
                <>
                  <CheckCircle2 className="w-10 h-10 text-primary-600 mb-2" />
                  <p className="text-sm font-semibold text-text-primary">
                    Acknowledged by Employer
                  </p>
                </>
              ) : (
                <>
                  <Clock className="w-10 h-10 text-amber-500 mb-2" />
                  <p className="text-sm font-semibold text-text-primary">
                    Worker Reported Payment
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    Not yet confirmed by employer
                  </p>
                </>
              )}
            </Card>

            <Button variant="outline" fullWidth onClick={() => navigate('/acknowledgements')}>
              View All Acknowledgements
            </Button>
          </>
        ) : null}
      </div>
    </PageContainer>
  );
}

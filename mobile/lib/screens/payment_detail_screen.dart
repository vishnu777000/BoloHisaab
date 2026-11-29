import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/theme.dart';
import '../widgets/common_widgets.dart';

class PaymentDetailScreen extends StatefulWidget {
  final String paymentId;
  const PaymentDetailScreen({super.key, required this.paymentId});

  @override
  State<PaymentDetailScreen> createState() => _PaymentDetailScreenState();
}

class _PaymentDetailScreenState extends State<PaymentDetailScreen> {
  Map<String, dynamic>? _payment;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    DioClient.instance.get('/payments/${widget.paymentId}').then((res) {
      if (mounted) {
        setState(() {
          _payment = Map<String, dynamic>.from(DioClient.unwrap(res) as Map);
          _loading = false;
        });
      }
    }).catchError((_) {
      if (mounted) setState(() => _loading = false);
    });
  }

  @override
  Widget build(BuildContext context) {
    final confirmed = _payment?['verification_status'] == 'employer_confirmed';
    return Scaffold(
      appBar: AppBar(title: const Text('Acknowledgement')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _payment == null
              ? const Center(child: Text('Payment not found'))
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    AppCard(
                      color: AppColors.primaryLight.withValues(alpha: 0.6),
                      borderColor: const Color(0xFFC8E6C9),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              const Text('Payment Acknowledgement', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                              StatusBadge(label: confirmed ? 'Acknowledged' : 'Worker Reported', variant: confirmed ? 'acknowledged' : 'pending'),
                            ],
                          ),
                          const SizedBox(height: 16),
                          Text('Employer: ${_payment!['employer_name'] ?? 'Direct'}', style: const TextStyle(fontWeight: FontWeight.w600)),
                          const SizedBox(height: 8),
                          Text('Amount: ${Formatters.currency(_payment!['amount'] as num?)}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                          const SizedBox(height: 8),
                          Text('Date: ${Formatters.dateLong(_payment!['payment_date']?.toString())}', style: const TextStyle(color: AppColors.textSecondary)),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    AppCard(
                      child: Column(
                        children: [
                          Icon(confirmed ? Icons.verified : Icons.schedule, size: 42, color: confirmed ? AppColors.primary : AppColors.accentAmber),
                          const SizedBox(height: 8),
                          Text(confirmed ? 'Acknowledged by Employer' : 'Worker Reported Payment', style: const TextStyle(fontWeight: FontWeight.w700)),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    OutlinedButton(
                      onPressed: () => context.push('/acknowledgements'),
                      style: OutlinedButton.styleFrom(minimumSize: const Size(double.infinity, 48)),
                      child: const Text('View All Acknowledgements'),
                    ),
                  ],
                ),
    );
  }
}

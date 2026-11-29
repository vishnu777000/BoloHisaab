class WageCalculator {
  static double calculateHours(String startHHMM, String endHHMM, int breakMins) {
    final s = _toMinutes(startHHMM);
    final e = _toMinutes(endHHMM);
    if (s == null || e == null) return 8.0;
    var diff = e - s;
    if (diff <= 0) diff += 24 * 60;
    final net = diff - breakMins;
    if (net <= 0) return 0.5;
    return ((net / 60.0) * 100).round() / 100.0;
  }

  static int? _toMinutes(String hhmm) {
    final parts = hhmm.split(':');
    if (parts.length != 2) return null;
    final h = int.tryParse(parts[0]);
    final m = int.tryParse(parts[1]);
    if (h == null || m == null || h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  }

  static int calculatePending(int agreedWage, int received) {
    if (agreedWage <= received) return 0;
    return agreedWage - received;
  }
}

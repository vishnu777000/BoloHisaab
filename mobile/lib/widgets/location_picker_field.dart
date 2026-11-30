import 'package:flutter/material.dart';
import '../core/theme.dart';

class IndiaLocations {
  static const Map<String, List<String>> cityPlaces = {
    'Hyderabad': ['Madhapur', 'Gachibowli', 'Kukatpally', 'Banjara Hills', 'Uppal', 'LB Nagar', 'Miyapur', 'Secunderabad', 'Shamshabad', 'Kondapur'],
    'Bengaluru': ['Whitefield', 'Electronic City', 'Koramangala', 'Yelahanka', 'Marathahalli', 'Indiranagar', 'Hebbal', 'Jayanagar', 'HSR Layout'],
    'Mumbai': ['Andheri', 'Bandra', 'Thane', 'Navi Mumbai', 'Powai', 'Borivali', 'Dadar', 'Kurla', 'Goregaon'],
    'Delhi NCR': ['Gurugram', 'Noida', 'Dwarka', 'Rohini', 'Saket', 'Faridabad', 'Ghaziabad', 'Karol Bagh'],
    'Chennai': ['T. Nagar', 'OMR', 'Velachery', 'Ambattur', 'Tambaram', 'Adyar', 'Anna Nagar', 'Guindy'],
    'Pune': ['Hinjewadi', 'Wakad', 'Kothrud', 'Baner', 'Hadapsar', 'Viman Nagar', 'Pimpri-Chinchwad'],
    'Visakhapatnam': ['MVP Colony', 'Gajuwaka', 'Madhurawada', 'Dwaraka Nagar', 'Rushikonda', 'Anakapalle'],
    'Vijayawada': ['Benz Circle', 'Gannavaram', 'Patamata', 'Auto Nagar', 'Gollapudi', 'Mangalagiri'],
    'Warangal': ['Hanamkonda', 'Kazipet', 'Subedari', 'Narsampet', 'Nakkalagutta'],
    'Tirupati': ['Tiruchanur', 'Renigunta', 'Alipiri', 'MR Palli', 'Chandragiri'],
    'Kolkata': ['Salt Lake', 'New Town', 'Howrah', 'Park Street', 'Rajarhat', 'Behala'],
    'Ahmedabad': ['SG Highway', 'Bopal', 'Naroda', 'Satellite', 'Maninagar', 'Chandkheda'],
    'Kochi': ['Kakkanad', 'Edappally', 'Aluva', 'Vyttila', 'Fort Kochi', 'Kalamassery'],
    'Jaipur': ['Malviya Nagar', 'Vaishali Nagar', 'Mansarovar', 'Sitapura', 'Jagatpura'],
  };

  static List<String> get cities => cityPlaces.keys.toList();

  static List<String> placesForCity(String? text) {
    if (text == null || text.trim().isEmpty) return [];
    final lower = text.trim().toLowerCase();
    for (final entry in cityPlaces.entries) {
      if (lower.contains(entry.key.toLowerCase())) {
        return entry.value;
      }
    }
    return [];
  }
}

class LocationPickerField extends StatefulWidget {
  final TextEditingController controller;
  final String label;
  final String? defaultCity;
  final ValueChanged<String>? onChanged;

  const LocationPickerField({
    super.key,
    required this.controller,
    this.label = 'Location / City & Area',
    this.defaultCity,
    this.onChanged,
  });

  @override
  State<LocationPickerField> createState() => _LocationPickerFieldState();
}

class _LocationPickerFieldState extends State<LocationPickerField> {
  String? _selectedCity;

  @override
  void initState() {
    super.initState();
    _detectCity(widget.controller.text.isNotEmpty ? widget.controller.text : (widget.defaultCity ?? ''));
  }

  void _detectCity(String text) {
    final lower = text.toLowerCase();
    for (final c in IndiaLocations.cities) {
      if (lower.contains(c.toLowerCase())) {
        _selectedCity = c;
        return;
      }
    }
  }

  void _openCitySheet() {
    final searchCtrl = TextEditingController();
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) {
          final q = searchCtrl.text.trim().toLowerCase();
          final allItems = <String>[];
          if (_selectedCity != null) {
            for (final place in IndiaLocations.cityPlaces[_selectedCity] ?? []) {
              allItems.add('$place, $_selectedCity');
            }
          }
          for (final city in IndiaLocations.cities) {
            allItems.add(city);
            if (q.isNotEmpty) {
              for (final place in IndiaLocations.cityPlaces[city] ?? []) {
                allItems.add('$place, $city');
              }
            }
          }
          final filtered = allItems.where((x) => q.isEmpty || x.toLowerCase().contains(q)).toSet().toList();

          return DraggableScrollableSheet(
            initialChildSize: 0.7,
            maxChildSize: 0.9,
            minChildSize: 0.4,
            expand: false,
            builder: (_, scrollCtrl) => Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Select City or Area', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 10),
                  TextField(
                    controller: searchCtrl,
                    onChanged: (_) => setS(() {}),
                    decoration: InputDecoration(
                      hintText: 'Search city or locality (e.g. Madhapur, Hyderabad)',
                      prefixIcon: const Icon(Icons.search),
                      isDense: true,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(24)),
                    ),
                  ),
                  const SizedBox(height: 10),
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: IndiaLocations.cities.map((c) {
                        final active = _selectedCity == c;
                        return Padding(
                          padding: const EdgeInsets.only(right: 6),
                          child: ChoiceChip(
                            label: Text(c),
                            selected: active,
                            selectedColor: AppColors.primaryLight,
                            onSelected: (_) => setS(() => _selectedCity = c),
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Expanded(
                    child: ListView.builder(
                      controller: scrollCtrl,
                      itemCount: filtered.length + (q.isNotEmpty ? 1 : 0),
                      itemBuilder: (_, i) {
                        if (q.isNotEmpty && i == filtered.length) {
                          return ListTile(
                            leading: const Icon(Icons.add_location_alt_outlined, color: AppColors.primaryDark),
                            title: Text('Use "${searchCtrl.text.trim()}"'),
                            onTap: () {
                              widget.controller.text = searchCtrl.text.trim();
                              widget.onChanged?.call(widget.controller.text);
                              Navigator.pop(ctx);
                            },
                          );
                        }
                        final item = filtered[i];
                        return ListTile(
                          leading: const Icon(Icons.location_on_outlined, color: AppColors.primaryDark),
                          title: Text(item),
                          onTap: () {
                            if (IndiaLocations.cities.contains(item)) {
                              setS(() => _selectedCity = item);
                              widget.controller.text = item;
                              widget.onChanged?.call(item);
                            } else {
                              widget.controller.text = item;
                              widget.onChanged?.call(item);
                              Navigator.pop(ctx);
                            }
                          },
                        );
                      },
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final places = IndiaLocations.placesForCity(widget.controller.text.isNotEmpty ? widget.controller.text : _selectedCity);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextField(
          controller: widget.controller,
          onChanged: (v) {
            _detectCity(v);
            widget.onChanged?.call(v);
            setState(() {});
          },
          decoration: InputDecoration(
            labelText: widget.label,
            hintText: 'Tap search icon to pick city & area',
            prefixIcon: const Icon(Icons.location_on_outlined),
            suffixIcon: IconButton(
              icon: const Icon(Icons.search, color: AppColors.primaryDark),
              onPressed: _openCitySheet,
              tooltip: 'Browse cities & areas',
            ),
          ),
        ),
        if (places.isNotEmpty) ...[
          const SizedBox(height: 6),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: places.take(6).map((p) {
                final city = _selectedCity ?? '';
                final full = city.isNotEmpty ? '$p, $city' : p;
                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ActionChip(
                    label: Text(p, style: const TextStyle(fontSize: 11)),
                    backgroundColor: AppColors.primaryLight.withValues(alpha: 0.6),
                    onPressed: () {
                      widget.controller.text = full;
                      widget.onChanged?.call(full);
                      setState(() {});
                    },
                  ),
                );
              }).toList(),
            ),
          ),
        ],
      ],
    );
  }
}

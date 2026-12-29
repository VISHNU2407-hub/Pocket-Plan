import 'package:flutter/material.dart';

class GroupPalette {
  final Color accent;
  final Color cardBgLight;
  final Color cardBgDark;
  final Color borderLight;
  final Color borderDark;
  final Color badgeBgLight;
  final Color badgeBgDark;

  const GroupPalette({
    required this.accent,
    required this.cardBgLight,
    required this.cardBgDark,
    required this.borderLight,
    required this.borderDark,
    required this.badgeBgLight,
    required this.badgeBgDark,
  });
}

const _palettes = <String, GroupPalette>{
  'rose': GroupPalette(
    accent: Color(0xFFE11D48),
    cardBgLight: Color(0xFFFFF1F2),
    cardBgDark: Color(0xFF2B1218),
    borderLight: Color(0xFFFECDD3),
    borderDark: Color(0xFF5C1E2E),
    badgeBgLight: Color(0xFFFFE4E6),
    badgeBgDark: Color(0xFF4C1625),
  ),
  'amber': GroupPalette(
    accent: Color(0xFFD97706),
    cardBgLight: Color(0xFFFFFBEB),
    cardBgDark: Color(0xFF2A1D0D),
    borderLight: Color(0xFFFDE68A),
    borderDark: Color(0xFF5C3E14),
    badgeBgLight: Color(0xFFFEF3C7),
    badgeBgDark: Color(0xFF4A3110),
  ),
  'sky': GroupPalette(
    accent: Color(0xFF0284C7),
    cardBgLight: Color(0xFFF0F9FF),
    cardBgDark: Color(0xFF0E2130),
    borderLight: Color(0xFFBAE6FD),
    borderDark: Color(0xFF194566),
    badgeBgLight: Color(0xFFE0F2FE),
    badgeBgDark: Color(0xFF133853),
  ),
  'emerald': GroupPalette(
    accent: Color(0xFF059669),
    cardBgLight: Color(0xFFECFDF5),
    cardBgDark: Color(0xFF0C261E),
    borderLight: Color(0xFFA7F3D0),
    borderDark: Color(0xFF16523F),
    badgeBgLight: Color(0xFFD1FAE5),
    badgeBgDark: Color(0xFF124234),
  ),
  'violet': GroupPalette(
    accent: Color(0xFF7C3AED),
    cardBgLight: Color(0xFFF5F3FF),
    cardBgDark: Color(0xFF1D1433),
    borderLight: Color(0xFFDDD6FE),
    borderDark: Color(0xFF3E2970),
    badgeBgLight: Color(0xFFEDE9FE),
    badgeBgDark: Color(0xFF312059),
  ),
  'indigo': GroupPalette(
    accent: Color(0xFF4F46E5),
    cardBgLight: Color(0xFFEEF2FF),
    cardBgDark: Color(0xFF141833),
    borderLight: Color(0xFFC7D2FE),
    borderDark: Color(0xFF2B3470),
    badgeBgLight: Color(0xFFE0E7FF),
    badgeBgDark: Color(0xFF232A5C),
  ),
};

const _order = ['violet', 'sky', 'emerald', 'amber', 'rose', 'indigo'];

GroupPalette getGroupPalette(String groupName, [int index = 0]) {
  final lower = groupName.toLowerCase();
  if (lower.contains('not urgent') && lower.contains('unimportant')) {
    return _palettes['emerald']!;
  }
  if (lower.contains('not urgent') && lower.contains('important')) {
    return _palettes['amber']!;
  }
  if (lower.contains('urgent') && lower.contains('unimportant')) {
    return _palettes['sky']!;
  }
  if (lower.contains('urgent') && lower.contains('important')) {
    return _palettes['rose']!;
  }
  if (lower.contains('quick')) {
    return _palettes['indigo']!;
  }

  var hash = index;
  for (final code in groupName.codeUnits) {
    hash = (hash * 31 + code) % 997;
  }
  return _palettes[_order[hash.abs() % _order.length]]!;
}

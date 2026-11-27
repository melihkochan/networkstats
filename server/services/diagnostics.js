/**
 * NetPulse Smart Diagnostic Engine ("Akıllı Ağ Doktoru")
 * Correlates ALL live telemetry into a 0-100 Health Score, prioritized actionable findings,
 * and powers the interactive Turkish Network Assistant Q&A.
 */

export function buildDiagnosticsReport(state) {
  const {
    system,
    wifi,
    lan,
    modem,
    modemData,
    upnp,
    speed,
    bottleneck,
    dns,
    processes,
    tcpAudit
  } = state;

  const findings = [];
  const scores = {
    wifi: 90,
    speed: 85,
    latency: 88,
    security: 92,
    system: 90
  };

  // 1. WI-FI DIAGNOSTICS
  if (wifi?.connected && wifi.activeInterface) {
    const iface = wifi.activeInterface;
    const analysis = wifi.analysis || {};

    if (iface.signalPercent < 55) {
      scores.wifi -= 30;
      findings.push({
        id: 'wifi_weak_signal',
        category: 'Wi-Fi',
        severity: 'critical',
        title: `Zayıf Wi-Fi Sinyali (%${iface.signalPercent} / ${iface.rssiDbm} dBm)`,
        detail: `Bağlı olduğunuz "${iface.ssid}" sinyal gücü kritik seviyede düşük. Bu durum bağlantı hızını %50-70 düşürür ve ani ping sıçramalarına yol açar.`,
        impact: 'Yüksek Hız & Ping Etkisi',
        action: { type: 'navigate', target: 'wifi', label: 'Wi-Fi Spektrumunu Gör' }
      });
    } else if (iface.signalPercent < 72) {
      scores.wifi -= 14;
      findings.push({
        id: 'wifi_medium_signal',
        category: 'Wi-Fi',
        severity: 'warning',
        title: `Orta Seviye Wi-Fi Sinyali (%${iface.signalPercent})`,
        detail: `Modem ile aranızda engel/mesafe var. Modemi daha merkezi/yüksek bir konuma almak veya mesh/repeater kullanmak verimi artırır.`,
        impact: 'Orta Etki',
        action: { type: 'navigate', target: 'wifi', label: 'Detayları Gör' }
      });
    }

    if (iface.band?.includes('2.4') && analysis.has5GhzSibling) {
      scores.wifi -= 22;
      findings.push({
        id: 'wifi_stuck_24',
        category: 'Wi-Fi',
        severity: 'critical',
        title: 'Modeminizde 5 GHz Varken 2.4 GHz Kullanıyorsunuz!',
        detail: `Şu an kalabalık 2.4 GHz bandında (Kanal ${iface.channel}, ${analysis.neighborCount24} komşu ağ) bağlısınız. Modeminizin 5 GHz ağına geçmek tek başına hızınızı 2 kata kadar artırabilir!`,
        impact: '2x Hız Potansiyeli',
        action: {
          type: 'apply_wifi_channel',
          band: '5 GHz',
          channel: analysis.best5?.channel || 36,
          label: `5 GHz Önerilen Kanal (${analysis.best5?.channel || 36})`
        }
      });
    }

    if (analysis.currentCongestion >= 45 && analysis.recommendation?.severity !== 'good') {
      scores.wifi -= 20;
      const rec = analysis.recommendation;
      findings.push({
        id: 'wifi_channel_congestion',
        category: 'Wi-Fi',
        severity: 'critical',
        title: `Yoğun Wi-Fi Kanal Çakışması (Kanal ${iface.channel} — %${analysis.currentCongestion} Parazit)`,
        detail: rec?.summary || `Kanalınızda çok fazla komşu modem çakışıyor. Kanal ${rec?.targetChannel} çok daha boş.`,
        impact: 'Hız & Kararlılık Artışı',
        action: {
          type: 'apply_wifi_channel',
          band: rec?.targetBand || iface.band,
          channel: rec?.targetChannel || analysis.best24?.channel || 1,
          label: `Tek Tık Kanal ${rec?.targetChannel || 1}'e Geç`
        }
      });
    }

    if (iface.receiveRateMbps > 0 && iface.receiveRateMbps <= 72) {
      scores.wifi -= 15;
      findings.push({
        id: 'wifi_low_link_rate',
        category: 'Wi-Fi',
        severity: 'warning',
        title: `Düşük Wi-Fi Link Hızı (${iface.receiveRateMbps} Mbps)`,
        detail: `Bilgisayarınız modemle yalnızca ${iface.receiveRateMbps} Mbps fiziksel hızda anlaşmış (20 MHz 2.4 GHz veya güç tasarrufu modu). Gerçek indirme hızınız bunun yaklaşık yarısıyla sınırlı kalır.`,
        impact: 'Darboğaz Riski',
        action: { type: 'navigate', target: 'wifi', label: 'Wi-Fi Analizine Git' }
      });
    }
  } else if (system?.primary) {
    scores.wifi = 98; // Wired Ethernet has zero wireless interference!
  }

  // 2. SPEED & BUFFERBLOAT DIAGNOSTICS
  if (speed?.ok) {
    if (['D', 'F'].includes(speed.bufferbloatGrade)) {
      scores.speed -= 32;
      scores.latency -= 28;
      findings.push({
        id: 'bufferbloat_severe',
        category: 'Bufferbloat',
        severity: 'critical',
        title: `Ciddi Bufferbloat Tespit Edildi (Derece: ${speed.bufferbloatGrade}, +${speed.bufferbloatDeltaMs} ms)`,
        detail: `Boşta ${speed.idlePingMs} ms olan pinginiz indirme sırasında ${speed.downloadPingMs} ms, yükleme sırasında ${speed.uploadPingMs} ms'e fırlıyor! Ağda biri video izlerken veya dosya yüklerken oyunlarda ani lag/takılma olmasının bir numaralı sebebi budur.`,
        impact: 'Oyun & Görüntülü Görüşme Etkisi',
        action: { type: 'navigate', target: 'modem', label: 'Modem QoS / Ayarları Gör' }
      });
    } else if (speed.bufferbloatGrade === 'C') {
      scores.speed -= 14;
      scores.latency -= 12;
      findings.push({
        id: 'bufferbloat_mod',
        category: 'Bufferbloat',
        severity: 'warning',
        title: `Orta Seviye Bufferbloat (Derece: C, +${speed.bufferbloatDeltaMs} ms)`,
        detail: `Yük altında ping artışı mevcut. Modemde QoS / Bant Genişliği Sınırlaması açarak bu artışı %80 azaltabilirsiniz.`,
        impact: 'Gecikme İyileştirmesi',
        action: { type: 'navigate', target: 'speed', label: 'Test Detayları' }
      });
    }
  }

  // 3. BOTTLENECK DIAGNOSTICS
  if (bottleneck) {
    if (bottleneck.verdict === 'critical') {
      scores.latency -= 35;
      findings.push({
        id: 'bottleneck_critical',
        category: 'Darboğaz',
        severity: 'critical',
        title: bottleneck.culprit,
        detail: bottleneck.explanation,
        impact: 'Ana Yavaşlık Kaynağı',
        action: { type: 'navigate', target: 'speed', label: 'Atlama Haritasını Gör' }
      });
    } else if (bottleneck.verdict === 'warning') {
      scores.latency -= 15;
      findings.push({
        id: 'bottleneck_warn',
        category: 'Darboğaz',
        severity: 'warning',
        title: bottleneck.culprit,
        detail: bottleneck.explanation,
        impact: 'Gecikme Etkisi',
        action: { type: 'navigate', target: 'speed', label: 'İncele' }
      });
    }
  }

  // 4. DNS BENCHMARK DIAGNOSTICS
  if (dns?.fastest && dns.currentResult && dns.improvementMs >= 10 && dns.fastest.primary !== dns.currentResult.primary) {
    scores.system -= 14;
    findings.push({
      id: 'dns_slow',
      category: 'DNS',
      severity: 'opportunity',
      title: `Daha Hızlı DNS Mevcut: ${dns.fastest.name} (${dns.fastest.avgMs} ms vs ${dns.currentResult.avgMs} ms)`,
      detail: `Mevcut DNS sunucunuz (${dns.currentResult.primary}) yerine ${dns.fastest.name} (${dns.fastest.primary}) kullanarak web sitelerinin açılış tepkisini ortalama ${dns.improvementMs} ms hızlandırabilirsiniz.`,
      impact: 'Anında Tepki Hızı',
      action: {
        type: 'apply_dns',
        primaryDns: dns.fastest.primary,
        secondaryDns: dns.fastest.secondary,
        label: `Tek Tık ${dns.fastest.name} Uygula`
      }
    });
  }

  // 5. LAN DEVICES & SECURITY DIAGNOSTICS
  if (lan) {
    if (lan.newDeviceCount > 0) {
      scores.security -= Math.min(25, lan.newDeviceCount * 8);
      findings.push({
        id: 'lan_new_devices',
        category: 'Ağ Güvenliği',
        severity: 'warning',
        title: `Ağda ${lan.newDeviceCount} Yeni / Tanımlanmamış Cihaz Bulundu`,
        detail: `Toplam ${lan.totalCount} cihaz bağlı. Tanımadığınız cihazlar Wi-Fi şifrenizi kullanıyor ve bant genişliğinizi tüketiyor olabilir.`,
        impact: 'Güvenlik & Bant Genişliği',
        action: { type: 'navigate', target: 'devices', label: 'Bağlı Cihazları İncele' }
      });
    }
    if (lan.totalCount >= 12) {
      scores.wifi -= 8;
      findings.push({
        id: 'lan_crowded',
        category: 'Cihaz Yoğunluğu',
        severity: 'opportunity',
        title: `Ağda Çok Fazla Aktif Cihaz (${lan.totalCount} Cihaz)`,
        detail: `Standart ISS modemleri 12+ eşzamanlı cihazda işlemci/Wi-Fi airtime tıkanması yaşayabilir. Akıllı ev/IoT cihazları 2.4 GHz'de, PC ve telefonları 5 GHz'de tutun.`,
        impact: 'Ağ Kararlılığı',
        action: { type: 'navigate', target: 'devices', label: 'Cihazları Yönet' }
      });
    }
  }

  // 6. ETHERNET 100M CAP, CGNAT, UPNP & MODEM LINE STATS
  const ethSpeedMbps = system?.primary?.speedBps ? Math.round(system.primary.speedBps / 1_000_000) : 0;
  if (system?.primary?.type === 'Ethernet' && ethSpeedMbps === 100) {
    scores.speed -= 10;
    findings.push({
      id: 'ethernet_100m_cap',
      category: 'Kablo / Port',
      severity: 'opportunity',
      title: 'Ethernet Bağlantısı 100 Mbps (Fast Ethernet) Modunda',
      detail: 'Bilgisayarınız modeme 1000 Mbps (Gigabit) yerine 100 Mbps ile bağlı. 100 Mbps port TCP/IP üst başlıklarıyla gerçekte en fazla ~92-94 Mbps taşıyabilir; kablo/uç kaybıyla 70 Mbps civarına düşebilir. Cat5e/Cat6 kablo ve Gigabit LAN port kontrolü önerilir.',
      impact: 'Hız Tavanı',
      action: { type: 'navigate', target: 'region', label: '100→70 Mbps Analizini Gör' }
    });
  }

  const hop2Ip = bottleneck?.hops?.find((h) => h.hop === 2)?.ip || '';
  const cgnatByHop2 = /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./.test(hop2Ip);
  if (upnp?.natType === 'CGNAT' || cgnatByHop2) {
    findings.push({
      id: 'cgnat_detected',
      category: 'Modem / Port',
      severity: 'warning',
      title: `CGNAT Havuzundasınız (${upnp?.externalIp || hop2Ip})`,
      detail: `İnternet sağlayıcınız trafiğinizi paylaşımlı CGNAT geçidinden (${upnp?.externalIp || hop2Ip}) geçiriyor. Akşam saatlerinde yoğunluk artabilir ve dışarıdan port yönlendirme (oyun sunucusu/RDP) için ISS Statik IP gerekir.`,
      impact: 'Port Açma & Akşam Yoğunluğu',
      action: { type: 'navigate', target: 'region', label: 'Bölge & Altyapıyı Gör' }
    });
  }

  if (modemData?.ok && modemData.lineStats) {
    const ls = modemData.lineStats;
    if (ls.snrDownDb !== undefined && ls.snrDownDb !== null && ls.snrDownDb < 8) {
      scores.latency -= 20;
      findings.push({
        id: 'dsl_low_snr',
        category: 'Modem Hattı',
        severity: 'critical',
        title: `Kritik Düşük DSL SNR Margin (${ls.snrDownDb} dB)`,
        detail: `8 dB altı SNR değeri hatta yoğun parazit ve kopma riski demektir. Bina içi telefon kablosu/ek yerleri veya splitter kontrol edilmelidir.`,
        impact: 'Kopma & Hız Düşüşü',
        action: { type: 'navigate', target: 'modem', label: 'Hat Değerlerini Gör' }
      });
    }
    if (ls.opticalRxDbm !== undefined && ls.opticalRxDbm !== null && ls.opticalRxDbm < -27) {
      scores.latency -= 18;
      findings.push({
        id: 'fiber_low_rx',
        category: 'Fiber Hattı',
        severity: 'warning',
        title: `Zayıf Fiber Optik Sinyal (${ls.opticalRxDbm} dBm)`,
        detail: `Fiber optik alım gücü -27 dBm altında. Fiber kablonuzda bükülme/kırılma veya konnektör kirliliği olabilir.`,
        impact: 'Fiber Kararlılığı',
        action: { type: 'navigate', target: 'modem', label: 'Modem Detayı' }
      });
    }
  }

  // 7. WINDOWS TCP STACK & HEAVY PROCESSES
  if (tcpAudit?.issues?.length) {
    scores.system -= 18;
    for (const iss of tcpAudit.issues) {
      findings.push({
        id: `tcp_${iss.id}`,
        category: 'Windows Ağ Yığını',
        severity: 'warning',
        title: iss.title,
        detail: iss.detail,
        impact: 'İndirme Hızı Etkisi',
        action: { type: 'optimize_tcp', label: 'Tek Tık TCP Optimize Et' }
      });
    }
  }

  if (processes?.heavySuspects?.length) {
    const names = processes.heavySuspects.slice(0, 3).map((p) => p.name).join(', ');
    findings.push({
      id: 'heavy_processes',
      category: 'Uygulamalar',
      severity: 'opportunity',
      title: `Arka Planda Yoğun Ağ Bağlantısı Kuran Uygulamalar: ${names}`,
      detail: `Bu uygulamalar şu an çok sayıda harici bağlantı açık tutuyor. Oyun veya hız testi öncesi gereksiz indirme/bulut senkronizasyonlarını duraklatmanız pingi düşürür.`,
      impact: 'Anlık Ping & Hız',
      action: { type: 'navigate', target: 'processes', label: 'Uygulamaları Gör' }
    });
  }

  // Clamp scores
  for (const k of Object.keys(scores)) {
    scores[k] = Math.max(15, Math.min(100, Math.round(scores[k])));
  }

  const overallScore = Math.round(
    scores.wifi * 0.25 +
    scores.speed * 0.25 +
    scores.latency * 0.25 +
    scores.security * 0.12 +
    scores.system * 0.13
  );

  // Sort findings by severity
  const sevOrder = { critical: 0, warning: 1, opportunity: 2, good: 3 };
  findings.sort((a, b) => (sevOrder[a.severity] ?? 9) - (sevOrder[b.severity] ?? 9));

  if (findings.length === 0) {
    findings.push({
      id: 'all_good',
      category: 'Genel Durum',
      severity: 'good',
      title: 'Ağınızda Kritik Bir Darboğaz Tespit Edilmedi',
      detail: 'Tarama verilerinize göre bağlantınız genel olarak sağlıklı. Daha derin analiz için Hız & Bufferbloat testini ve Modem Arayüz bağlantısını çalıştırabilirsiniz.',
      impact: 'Optimum',
      action: { type: 'navigate', target: 'speed', label: 'Hız & Bufferbloat Testi Yap' }
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    overallScore,
    grade: overallScore >= 88 ? 'Mükemmel' : overallScore >= 74 ? 'İyi' : overallScore >= 55 ? 'İyileştirilebilir' : 'Kritik Darboğaz',
    pillars: scores,
    criticalCount: findings.filter((f) => f.severity === 'critical').length,
    warningCount: findings.filter((f) => f.severity === 'warning').length,
    findings
  };
}

/**
 * Interactive Turkish Network Doctor Q&A grounded in LIVE collected telemetry.
 */
export function answerNetworkQuestion(question, state) {
  const q = String(question || '').toLowerCase();
  const report = buildDiagnosticsReport(state);
  const { wifi, lan, modem, modemData, upnp, speed, bottleneck, dns, processes } = state;

  const lines = [];

  if (/yavaş|hız|neden|ne oluyor|sorun|darboğaz|özet|rapor|70|100/.test(q)) {
    lines.push(`**Kochan NetPulse Canlı Ağ Teşhisi (Sağlık Skoru: ${report.overallScore}/100 — ${report.grade})**\n`);
    if (bottleneck) {
      lines.push(`- **Darboğaz Analizi:** ${bottleneck.culprit} — ${bottleneck.explanation}`);
    }
    if (wifi?.connected && wifi.activeInterface) {
      const w = wifi.activeInterface;
      lines.push(`- **Wi-Fi Durumu:** "${w.ssid}" (${w.band}, Kanal ${w.channel}), Sinyal %${w.signalPercent} (${w.rssiDbm} dBm), Link Hızı ${w.receiveRateMbps}/${w.transmitRateMbps} Mbps, Kanal Paraziti %${wifi.analysis?.currentCongestion ?? 0}.`);
    }
    if (speed?.ok) {
      lines.push(`- **Son Hız & Bufferbloat:** İndirme **${speed.downloadMbps} Mbps**, Yükleme **${speed.uploadMbps} Mbps**, Boşta Ping **${speed.idlePingMs} ms**, Yük Altında Ping **${speed.downloadPingMs}/${speed.uploadPingMs} ms** (Bufferbloat: **${speed.bufferbloatGrade}**).`);
    }
    if (report.findings.length) {
      lines.push('\n**Öncelikli Aksiyonlar:**');
      for (const f of report.findings.slice(0, 4)) {
        lines.push(`1. **${f.title}:** ${f.detail}`);
      }
    }
    return { answer: lines.join('\n'), relatedFindings: report.findings.slice(0, 3) };
  }

  if (/kanal|wi-fi|wifi|sinyal|5\s*ghz|2\.4/.test(q)) {
    if (!wifi?.available) {
      return { answer: 'Bu bilgisayarda aktif bir Wi-Fi adaptörü algılanmadı (muhtemelen kablolu Ethernet kullanıyorsunuz — bu zaten en kararlı bağlantı türüdür!).', relatedFindings: [] };
    }
    const w = wifi.activeInterface;
    const a = wifi.analysis;
    lines.push(`**Wi-Fi Spektrum & Kanal Önerisi:**\n`);
    if (w?.state === 'connected') {
      lines.push(`- Şu an **"${w.ssid}"** ağına **${w.band} / Kanal ${w.channel}** üzerinden bağlısınız (Sinyal: %${w.signalPercent}, Link Hızı: ${w.receiveRateMbps} Mbps).`);
    }
    lines.push(`- Çevrede **${a.neighborCount24}** adet 2.4 GHz ve **${a.neighborCount5}** adet 5 GHz komşu yayın tespit edildi.`);
    lines.push(`- **En Temiz 2.4 GHz Kanalı:** Kanal **${a.best24?.channel}** (yoğunluk skoru: %${a.best24?.interferenceScore})`);
    lines.push(`- **En Temiz 5 GHz Kanalı:** Kanal **${a.best5?.channel}** (yoğunluk skoru: %${a.best5?.interferenceScore})`);
    if (a.recommendation) {
      lines.push(`\n**Tavsiye:** ${a.recommendation.summary}`);
    }
    return { answer: lines.join('\n'), relatedFindings: report.findings.filter((f) => f.category === 'Wi-Fi') };
  }

  if (/kim|cihaz|bağlı|yabancı|çalıy|komşu/.test(q)) {
    if (!lan) {
      return { answer: 'Henüz yerel ağ taraması yapılmamış. Üstteki "Tam Tarama" veya Cihazlar sekmesinden tarama başlatabilirsiniz.', relatedFindings: [] };
    }
    lines.push(`**Ağınızda Şu An ${lan.totalCount} Cihaz Algılandı (${lan.subnet}):**\n`);
    if (lan.newDeviceCount > 0) {
      lines.push(`- Dikkat: **${lan.newDeviceCount} yeni / tanımlanmamış cihaz** tespit edildi!`);
    }
    for (const d of lan.devices.slice(0, 12)) {
      const tag = d.isGateway ? '[Modem]' : d.isSelf ? '[Bu PC]' : d.trusted ? '[Güvenilen]' : '[Bilinmiyor]';
      lines.push(`- \`${d.ip}\` — **${d.label || d.hostname || d.vendor}** (${d.mac}) ${tag}`);
    }
    return { answer: lines.join('\n'), relatedFindings: report.findings.filter((f) => f.category === 'Ağ Güvenliği') };
  }

  if (/ping|lag|oyun|bufferbloat|jitter|ms/.test(q)) {
    lines.push('**Ping, Lag & Oyun Optimizasyonu Analizi:**\n');
    if (bottleneck) {
      lines.push(`- **Modem Pingi:** ${bottleneck.gatewayStats?.avgMs ?? '-'} ms (Jitter: ${bottleneck.gatewayStats?.jitterMs ?? '-'} ms, Kayıp: %${bottleneck.gatewayStats?.lossPct ?? '-'})`);
      lines.push(`- **İnternet Pingi (1.1.1.1):** ${bottleneck.cfStats?.avgMs ?? '-'} ms (Kayıp: %${bottleneck.cfStats?.lossPct ?? '-'})`);
      lines.push(`- **Teşhis:** ${bottleneck.culprit}`);
    }
    if (speed?.ok) {
      lines.push(`- **Bufferbloat Derecesi:** **${speed.bufferbloatGrade}** (Boşta ${speed.idlePingMs} ms → İndirme ${speed.downloadPingMs} ms / Yükleme ${speed.uploadPingMs} ms)`);
      lines.push(`- ${speed.bufferbloatSummary}`);
    } else {
      lines.push('- Henüz Hız & Bufferbloat testi çalıştırılmadı. "Hız & Darboğaz" sekmesinden testi başlatarak yük altında ping şişmesi olup olmadığını ölçebilirsiniz.');
    }
    if (processes?.heavySuspects?.length) {
      lines.push(`- **Arka Planda Şüpheli Uygulamalar:** ${processes.heavySuspects.map((p) => `${p.name} (${p.externalCount} bağlantı)`).join(', ')}`);
    }
    return { answer: lines.join('\n'), relatedFindings: report.findings.filter((f) => /Bufferbloat|Darboğaz|Wi-Fi/.test(f.category)) };
  }

  if (/port|upnp|cgnat|nat|modem|snr|hat/.test(q)) {
    lines.push('**Modem, Hat & Port Durumu:**\n');
    if (modem) {
      lines.push(`- **Algılanan Modem:** ${modem.brand} ${modem.model || ''} (\`${modem.gatewayIp}\`, MAC: ${modem.gatewayMac})`);
      lines.push(`- **Açık Yönetim Portları:** ${modem.openPorts?.join(', ') || 'Yok'}`);
    }
    if (upnp) {
      lines.push(`- **UPnP IGD:** ${upnp.enabled ? 'Aktif (Tek tık port açma hazır!)' : 'Kapalı/Algılanmadı'}`);
      if (upnp.externalIp) {
        lines.push(`- **WAN IP / NAT:** \`${upnp.externalIp}\` (${upnp.natType === 'CGNAT' ? 'CGNAT Havuzu — dışarıdan port erişimi için ISS Statik IP gerekir' : upnp.natType})`);
      }
      lines.push(`- **Açık UPnP Port Kuralları:** ${upnp.portMappings?.length || 0} adet`);
    }
    if (modemData?.ok && modemData.lineStats && Object.keys(modemData.lineStats).length) {
      lines.push(`- **Modemden Çekilen Hat Değerleri:** ${JSON.stringify(modemData.lineStats)}`);
    } else {
      lines.push('- Modem arayüz kullanıcı adı & şifrenizi "Modem & Port" sekmesinden girerek SNR Margin, hat zayıflaması ve modem içi cihaz/Wi-Fi ayarlarını doğrudan çekebilirsiniz.');
    }
    return { answer: lines.join('\n'), relatedFindings: [] };
  }

  if (/dns/.test(q)) {
    if (!dns) {
      return { answer: 'Henüz DNS hız testi yapılmadı. "Optimizasyon" sekmesinden 7 DNS sağlayıcıyı canlı karşılaştırıp tek tıkla en hızlısına geçebilirsiniz.', relatedFindings: [] };
    }
    lines.push('**DNS Hız Karşılaştırması:**\n');
    for (const r of dns.results.slice(0, 5)) {
      lines.push(`- **${r.name}** (\`${r.primary}\`): ${r.reachable ? `${r.avgMs} ms` : 'Erişilemedi'} ${r.isCurrent ? '← Mevcut' : ''}`);
    }
    if (dns.fastest) {
      lines.push(`\n**Öneri:** En hızlı DNS **${dns.fastest.name} (${dns.fastest.primary})** — Optimizasyon sekmesinden tek tıkla uygulayabilirsiniz.`);
    }
    return { answer: lines.join('\n'), relatedFindings: report.findings.filter((f) => f.category === 'DNS') };
  }

  // General intelligent fallback summary
  lines.push(`**NetPulse Sağlık Skoru: ${report.overallScore}/100 (${report.grade})**\n`);
  lines.push(`Şu an elimdeki canlı verilere göre öne çıkan **${report.findings.length}** tespit var:`);
  for (const f of report.findings.slice(0, 4)) {
    lines.push(`- **${f.title}** (${f.category}): ${f.detail}`);
  }
  lines.push('\n*İpucu: "Wi-Fi kanalı ne olmalı?", "Neden pingim yüksek?", "Ağda kimler bağlı?", "Port / CGNAT durumum ne?" veya "En hızlı DNS hangisi?" diye sorabilirsiniz.*');
  return { answer: lines.join('\n'), relatedFindings: report.findings.slice(0, 3) };
}

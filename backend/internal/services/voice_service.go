package services

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
)

type VoiceEntities struct {
	WorkDate       string  `json:"work_date,omitempty"`
	StartTime      string  `json:"start_time,omitempty"`
	EndTime        string  `json:"end_time,omitempty"`
	BreakDuration  int     `json:"break_duration,omitempty"`
	WorkingHours   float64 `json:"working_hours,omitempty"`
	AgreedWage     int64   `json:"agreed_wage,omitempty"`
	AmountReceived int64   `json:"amount_received,omitempty"`
	Outstanding    int64   `json:"outstanding_amount,omitempty"`
	Amount         int64   `json:"amount,omitempty"`
	EmployerName   string  `json:"employer_name,omitempty"`
	Purpose        string  `json:"purpose,omitempty"`
}

type VoiceResult struct {
	DetectedLanguage string        `json:"detected_language"`
	Intent           string        `json:"intent"`
	Entities         VoiceEntities `json:"entities"`
	NeedsClarify     bool          `json:"needs_clarification"`
	ClarifyQuestion  string        `json:"clarification_question,omitempty"`
	SpokenResponse   string        `json:"spoken_response"`
	Provider         string        `json:"provider"`
}

type VoiceService struct {
	geminiAPIKey string
	geminiModel  string
	httpClient   *http.Client
}

func NewVoiceService(apiKey, model string) *VoiceService {
	if model == "" {
		model = "gemini-2.0-flash"
	}
	return &VoiceService{
		geminiAPIKey: apiKey,
		geminiModel:  model,
		httpClient:   &http.Client{Timeout: 12 * time.Second},
	}
}

func (vs *VoiceService) Process(ctx context.Context, text, preferredLang string, now time.Time) VoiceResult {
	detectedLang := detectLanguage(text, preferredLang)

	if vs.geminiAPIKey != "" {
		if res, err := vs.extractWithGemini(ctx, text, detectedLang, now); err == nil {
			res.Provider = "gemini"
			return finalizeVoiceResult(res, now)
		}
	}

	res := extractDeterministic(text, detectedLang, now)
	res.Provider = "deterministic"
	return finalizeVoiceResult(res, now)
}

func detectLanguage(text, fallback string) string {
	for _, r := range text {
		switch {
		case r >= 0x0C00 && r <= 0x0C7F:
			return "te"
		case r >= 0x0B80 && r <= 0x0BFF:
			return "ta"
		case r >= 0x0C80 && r <= 0x0CFF:
			return "kn"
		case r >= 0x0980 && r <= 0x09FF:
			return "bn"
		case r >= 0x0A80 && r <= 0x0AFF:
			return "gu"
		case r >= 0x0D00 && r <= 0x0D7F:
			return "ml"
		case r >= 0x0900 && r <= 0x097F:
			if fallback == "mr" {
				return "mr"
			}
			return "hi"
		}
	}
	lower := strings.ToLower(text)
	if strings.Contains(lower, "ninna") || strings.Contains(lower, "eeroju") || strings.Contains(lower, "kooli") {
		return "te"
	}
	if strings.Contains(lower, "naan") || strings.Contains(lower, "inniku") || strings.Contains(lower, "samba") {
		return "ta"
	}
	if strings.Contains(lower, "aaj") || strings.Contains(lower, "kal") || strings.Contains(lower, "dihadi") || strings.Contains(lower, "baje") {
		return "hi"
	}
	switch fallback {
	case "en", "hi", "te", "ta", "kn", "mr", "bn", "gu", "ml":
		return fallback
	default:
		return "en"
	}
}

func (vs *VoiceService) extractWithGemini(ctx context.Context, text, lang string, now time.Time) (VoiceResult, error) {
	today := now.Format("2006-01-02")
	prompt := fmt.Sprintf(`Extract structured wage/work intent from this Indian worker's voice transcript.
Today's date is %s. Language hint: %s.
Transcript: %q
Return ONLY valid JSON with:
{
  "detected_language": "en|hi|te",
  "intent": "record_work|record_payment|record_advance|query_pending|query_earnings|query_work_days|query_summary",
  "entities": {
    "work_date": "YYYY-MM-DD",
    "start_time": "HH:MM",
    "end_time": "HH:MM",
    "break_duration": 0,
    "working_hours": 8,
    "agreed_wage": 0,
    "amount_received": 0,
    "amount": 0,
    "employer_name": ""
  }
}`, today, lang, text)

	bodyMap := map[string]interface{}{
		"contents": []map[string]interface{}{
			{"parts": []map[string]string{{"text": prompt}}},
		},
		"generationConfig": map[string]interface{}{
			"responseMimeType": "application/json",
		},
	}
	payload, _ := json.Marshal(bodyMap)
	url := fmt.Sprintf("https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s", vs.geminiModel, vs.geminiAPIKey)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(payload))
	if err != nil {
		return VoiceResult{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := vs.httpClient.Do(req)
	if err != nil {
		return VoiceResult{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return VoiceResult{}, fmt.Errorf("gemini status %d", resp.StatusCode)
	}
	raw, _ := io.ReadAll(resp.Body)
	var gResp struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
	}
	if err := json.Unmarshal(raw, &gResp); err != nil || len(gResp.Candidates) == 0 || len(gResp.Candidates[0].Content.Parts) == 0 {
		return VoiceResult{}, fmt.Errorf("empty gemini response")
	}
	var parsed VoiceResult
	if err := json.Unmarshal([]byte(gResp.Candidates[0].Content.Parts[0].Text), &parsed); err != nil {
		return VoiceResult{}, err
	}
	return parsed, nil
}

var (
	reTimeRange = regexp.MustCompile(`(?i)(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|se|and|–|-|నుండి|से|முதல்|ರಿಂದ|पासून|থেকে|થી|മുതൽ)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?`)
	reHours     = regexp.MustCompile(`(?i)(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|ghante|గంటలు|घंटे|மணி|ಗಂಟೆ|तास|ঘণ্টা|કલાક|മണിക്കൂർ)`)
	reWage      = regexp.MustCompile(`(?i)(?:wage|daily wage|rate|dihadi|kooli|కూలీ|రోజు కూలీ|दिहाड़ी|मजदूरी|கூலி|ಸಂಬಳ|मजुरी|মজুরি|મજૂરી|കൂലി)[^\d]{0,20}(?:₹|rs\.?|rupees?|రూపాయలు|रुपये|ரூபாய்|ರೂಪಾಯಿ|टাকা|રૂપિયા|രൂപ)?\s*(\d[\d,]*)`)
	reWageRev   = regexp.MustCompile(`(?i)(\d[\d,]*)\s*(?:₹|rs\.?|rupees?|రూపాయలు|रुपये|ரூபாய்|ರೂಪಾಯಿ|टাকা|રૂપિયા|രൂപ)?\s*(?:wage|daily wage|dihadi|kooli|కూలీ|दिहाड़ी|मजदूरी|கூலி|मजुरी)`)
	reReceived  = regexp.MustCompile(`(?i)(?:received|paid me|paid|got|mile|mila|అందుకున్నాను|వచ్చాయి|వచ్చింది|ఇచ్చారు|मिले|मिला|दिए|பெற்றேன்|கொடுத்தார்|ಪಡೆದೆ|मिळाले|পেয়েছি|મળ્યા|ലഭിച്ചു)[^\d]{0,20}(?:₹|rs\.?|rupees?|రూపాయలు|रुपये|ரூபாய்|ರೂಪಾಯಿ|টাকা|રૂપિયા|രൂപ)?\s*(\d[\d,]*)`)
	reRecvRev   = regexp.MustCompile(`(?i)(\d[\d,]*)\s*(?:₹|rs\.?|rupees?|రూపాయలు|रुपये|ரூபாய்|ರೂಪಾಯಿ|টাকা|રૂપિયા|രൂപ)?\s*(?:received|paid|mile|mila|అందుకున్నాను|వచ్చాయి|వచ్చింది|ఇచ్చారు|मिले|मिला|दिए|பெற்றேன்|ಪಡೆದೆ|मिळाले|পেয়েছি|મળ્યા|ലഭിച്ചു)`)
	reAdvance   = regexp.MustCompile(`(?i)(?:advance|peshgi|అడ్వాన్స్|एडवांस|அட்வான்ஸ்|ಮುಂಗಡ|उचल|অগ্রিম|એડવાન્સ|അഡ്വാൻസ്)[^\d]{0,20}(?:₹|rs\.?|rupees?)?\s*(\d[\d,]*)`)
	reAnyMoney  = regexp.MustCompile(`(?:₹|rs\.?|rupees?|రూపాయలు|रुपये|ரூபாய்|ರೂಪಾಯಿ|টাকা|રૂપિયા|രൂപ)\s*(\d[\d,]*)|(\d[\d,]*)\s*(?:₹|rs\.?|rupees?|రూపాయలు|रुपये|ரூபாய்|ರೂಪಾಯಿ|টাকা|રૂપિયા|രൂപ)`)
	reLargeNum  = regexp.MustCompile(`\b(\d{2,6})\b`)
)

func extractDeterministic(text, lang string, now time.Time) VoiceResult {
	lower := strings.ToLower(text)
	res := VoiceResult{
		DetectedLanguage: lang,
		Entities: VoiceEntities{
			WorkDate:      now.Format("2006-01-02"),
			StartTime:     "08:00",
			EndTime:       "17:00",
			BreakDuration: 60,
		},
	}

	// Date detection
	if strings.Contains(lower, "yesterday") || strings.Contains(lower, "ninna") || strings.Contains(text, "నిన్న") || strings.Contains(text, "कल") {
		res.Entities.WorkDate = now.AddDate(0, 0, -1).Format("2006-01-02")
	}

	// Contractor / Supervisor queries
	if strings.Contains(lower, "present today") || strings.Contains(lower, "absent today") || strings.Contains(lower, "workers are present") {
		res.Intent = "query_today_attendance"
		return res
	}
	if strings.Contains(lower, "liability") || strings.Contains(lower, "wage report") {
		res.Intent = "query_wage_liability"
		return res
	}

	// Query intents
	if strings.Contains(lower, "pending") || strings.Contains(lower, "baaki") || strings.Contains(lower, "remaining") || strings.Contains(text, "బాకీ") || strings.Contains(text, "बकाया") {
		res.Intent = "query_pending"
		return res
	}
	if strings.Contains(lower, "how many days") || strings.Contains(lower, "kitne din") || strings.Contains(text, "ఎన్ని రోజులు") {
		res.Intent = "query_work_days"
		return res
	}
	if strings.Contains(lower, "earn") || strings.Contains(lower, "kamaya") || strings.Contains(lower, "how much") || strings.Contains(text, "సంపాదన") {
		res.Intent = "query_earnings"
		return res
	}

	// Advance intent
	if strings.Contains(lower, "advance") || strings.Contains(text, "అడ్వాన్స్") || strings.Contains(text, "एडवांस") {
		res.Intent = "record_advance"
		if m := reAdvance.FindStringSubmatch(text); len(m) > 1 {
			res.Entities.Amount = parseMoney(m[1])
		} else {
			res.Entities.Amount = findFirstMoney(text)
		}
		return res
	}

	// Time range
	if m := reTimeRange.FindStringSubmatch(text); len(m) >= 5 {
		res.Entities.StartTime = to24h(m[1], m[2], m[3], false)
		res.Entities.EndTime = to24h(m[4], m[5], m[6], true)
	}
	if m := reHours.FindStringSubmatch(text); len(m) > 1 {
		if h, err := strconv.ParseFloat(m[1], 64); err == nil && h > 0 {
			res.Entities.WorkingHours = h
		}
	}

	// Wage & received (supports both "wage 600" and "600 kooli" / "600 రూపాయలు కూలీ")
	recvMatch := ""
	if m := reReceived.FindStringSubmatch(text); len(m) > 1 {
		res.Entities.AmountReceived = parseMoney(m[1])
		recvMatch = m[1]
	} else if m := reRecvRev.FindStringSubmatch(text); len(m) > 1 {
		res.Entities.AmountReceived = parseMoney(m[1])
		recvMatch = m[1]
	}
	if m := reWageRev.FindStringSubmatch(text); len(m) > 1 && parseMoney(m[1]) >= 50 {
		res.Entities.AgreedWage = parseMoney(m[1])
	} else if m := reWage.FindStringSubmatch(text); len(m) > 1 && m[1] != recvMatch {
		res.Entities.AgreedWage = parseMoney(m[1])
	}

	hasWorkCue := strings.Contains(lower, "work") || strings.Contains(lower, "kaam") || strings.Contains(lower, "site") ||
		strings.Contains(text, "పని") || strings.Contains(text, "काम") || strings.Contains(text, "வேலை") ||
		strings.Contains(text, "ಕೆಲಸ") || strings.Contains(text, "কাজ") || strings.Contains(text, "કામ") ||
		strings.Contains(text, "ജോലി") || res.Entities.AgreedWage > 0

	if !hasWorkCue && (res.Entities.AmountReceived > 0 || findFirstMoney(text) > 0) {
		res.Intent = "record_payment"
		if res.Entities.AmountReceived > 0 {
			res.Entities.Amount = res.Entities.AmountReceived
		} else {
			res.Entities.Amount = findFirstMoney(text)
		}
		return res
	}

	res.Intent = "record_work"
	// Fallback: extract all money-sized numbers (>= 50) in order
	if res.Entities.AgreedWage == 0 {
		nums := findAllMoneyNumbers(text)
		if len(nums) >= 1 {
			res.Entities.AgreedWage = nums[0]
		}
		if len(nums) >= 2 && res.Entities.AmountReceived == 0 {
			res.Entities.AmountReceived = nums[1]
		}
	}
	return res
}

func finalizeVoiceResult(res VoiceResult, now time.Time) VoiceResult {
	if res.Entities.WorkDate == "" {
		res.Entities.WorkDate = now.Format("2006-01-02")
	}
	if res.Intent == "record_work" {
		if res.Entities.WorkingHours == 0 && res.Entities.StartTime != "" && res.Entities.EndTime != "" {
			if h, err := CalculateWorkingHours(res.Entities.StartTime, res.Entities.EndTime, res.Entities.BreakDuration); err == nil {
				res.Entities.WorkingHours = h
			}
		}
		if res.Entities.WorkingHours == 0 {
			res.Entities.WorkingHours = 8
		}
		res.Entities.Outstanding = CalculateOutstanding(res.Entities.AgreedWage, res.Entities.AmountReceived)

		if res.Entities.AgreedWage <= 0 {
			res.NeedsClarify = true
			res.ClarifyQuestion = "What was your agreed wage for this work?"
			res.SpokenResponse = res.ClarifyQuestion
		} else {
			res.SpokenResponse = buildWorkConfirmationSpeech(res.DetectedLanguage, res.Entities)
		}
	} else if res.Intent == "record_payment" {
		if res.Entities.Amount <= 0 {
			res.NeedsClarify = true
			res.ClarifyQuestion = "How much payment did you receive?"
			res.SpokenResponse = res.ClarifyQuestion
		} else {
			res.SpokenResponse = fmt.Sprintf("I understood you received ₹%d. Should I save this payment?", res.Entities.Amount)
		}
	} else if res.Intent == "record_advance" {
		if res.Entities.Amount <= 0 {
			res.NeedsClarify = true
			res.ClarifyQuestion = "How much advance did you take?"
			res.SpokenResponse = res.ClarifyQuestion
		} else {
			res.SpokenResponse = fmt.Sprintf("I understood you took an advance of ₹%d. Should I save this?", res.Entities.Amount)
		}
	}
	return res
}

func buildWorkConfirmationSpeech(lang string, e VoiceEntities) string {
	switch lang {
	case "te":
		return fmt.Sprintf("మీరు %s న %s నుండి %s వరకు పని చేశారని అర్థమైంది. ఒప్పుకున్న కూలీ ₹%d, అందుకున్నది ₹%d, బాకీ ₹%d. సేవ్ చేయమంటారా?",
			e.WorkDate, e.StartTime, e.EndTime, e.AgreedWage, e.AmountReceived, e.Outstanding)
	case "hi":
		return fmt.Sprintf("मैं समझा कि आपने %s को %s से %s तक काम किया। तय दिहाड़ी ₹%d है, ₹%d मिले और ₹%d बकाया है। क्या मैं इसे सेव कर दूं?",
			e.WorkDate, e.StartTime, e.EndTime, e.AgreedWage, e.AmountReceived, e.Outstanding)
	case "ta":
		return fmt.Sprintf("நீங்கள் %s அன்று %s முதல் %s வரை வேலை செய்தீர்கள் என்று புரிந்தது. கூலி ₹%d, பெற்றது ₹%d, பாக்கி ₹%d. சேமிக்கவா?",
			e.WorkDate, e.StartTime, e.EndTime, e.AgreedWage, e.AmountReceived, e.Outstanding)
	case "kn":
		return fmt.Sprintf("ನೀವು %s ರಂದು %s ರಿಂದ %s ರವರೆಗೆ ಕೆಲಸ ಮಾಡಿದ್ದೀರಿ. ಒಪ್ಪಿದ ಕೂಲಿ ₹%d, ಪಡೆದದ್ದು ₹%d, ಬಾಕಿ ₹%d. ಉಳಿಸಬೇಕೇ?",
			e.WorkDate, e.StartTime, e.EndTime, e.AgreedWage, e.AmountReceived, e.Outstanding)
	case "mr":
		return fmt.Sprintf("तुम्ही %s रोजी %s ते %s पर्यंत काम केले. ठरलेली मजुरी ₹%d, मिळाले ₹%d, बाकी ₹%d. सेव्ह करू का?",
			e.WorkDate, e.StartTime, e.EndTime, e.AgreedWage, e.AmountReceived, e.Outstanding)
	default:
		return fmt.Sprintf("I understood that you worked on %s from %s to %s. Your agreed wage is ₹%d and you received ₹%d. ₹%d is remaining. Should I save this record?",
			e.WorkDate, e.StartTime, e.EndTime, e.AgreedWage, e.AmountReceived, e.Outstanding)
	}
}

func parseMoney(s string) int64 {
	clean := strings.ReplaceAll(strings.TrimSpace(s), ",", "")
	v, _ := strconv.ParseInt(clean, 10, 64)
	return v
}

func findFirstMoney(text string) int64 {
	if m := reAnyMoney.FindStringSubmatch(text); len(m) >= 3 {
		if m[1] != "" {
			return parseMoney(m[1])
		}
		if m[2] != "" {
			return parseMoney(m[2])
		}
	}
	nums := findAllMoneyNumbers(text)
	if len(nums) > 0 {
		return nums[0]
	}
	return 0
}

func findAllMoneyNumbers(text string) []int64 {
	matches := reAllMoneyOrNums(text)
	var out []int64
	for _, v := range matches {
		if v >= 50 {
			out = append(out, v)
		}
	}
	return out
}

func reAllMoneyOrNums(text string) []int64 {
	var res []int64
	for _, m := range reLargeNum.FindAllString(strings.ReplaceAll(text, ",", ""), -1) {
		if v, err := strconv.ParseInt(m, 10, 64); err == nil {
			res = append(res, v)
		}
	}
	return res
}

func to24h(hStr, mStr, ampm string, isEnd bool) string {
	h, _ := strconv.Atoi(hStr)
	m := 0
	if mStr != "" {
		m, _ = strconv.Atoi(mStr)
	}
	ap := strings.ToLower(ampm)
	if ap == "pm" && h < 12 {
		h += 12
	} else if ap == "am" && h == 12 {
		h = 0
	} else if ap == "" && isEnd && h >= 1 && h <= 8 {
		h += 12
	}
	return fmt.Sprintf("%02d:%02d", h, m)
}

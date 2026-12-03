package handler

import (
	"log"
	"net/http"
	"strconv"
	"strings"

	"trading-review-system/backend/internal/dto"
	"trading-review-system/backend/internal/service"

	"github.com/gin-gonic/gin"
)

type RelativeRotationHandler struct {
	service *service.RelativeRotationService
}

func NewRelativeRotationHandler(service *service.RelativeRotationService) *RelativeRotationHandler {
	return &RelativeRotationHandler{service: service}
}

// GetLatestDate returns the most recent trade_date in stk_daily_kline.
func (h *RelativeRotationHandler) GetLatestDate(c *gin.Context) {
	date, err := h.service.GetLatestTradeDate()
	if err != nil {
		c.JSON(http.StatusInternalServerError, dto.APIResponse{Code: 500, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, dto.APIResponse{Code: 200, Message: "OK", Data: date})
}

// ListSectors returns every selectable sector for the manual picker.
func (h *RelativeRotationHandler) ListSectors(c *gin.Context) {
	sectors, err := h.service.ListSectors()
	if err != nil {
		log.Printf("[relative-rotation] list sectors error: %v", err)
		c.JSON(http.StatusInternalServerError, dto.APIResponse{Code: 500, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, dto.APIResponse{Code: 200, Message: "OK", Data: sectors})
}

// GetRadar returns the 相对轮动 radar for the requested sectors (comma-separated).
func (h *RelativeRotationHandler) GetRadar(c *gin.Context) {
	tradeDate := c.Query("trade_date")
	days := 25
	if d := c.Query("days"); d != "" {
		if n, err := strconv.Atoi(d); err == nil {
			days = n
		}
	}
	var sectors []string
	if s := c.Query("sectors"); s != "" {
		for _, p := range strings.Split(s, ",") {
			if p = strings.TrimSpace(p); p != "" {
				sectors = append(sectors, p)
			}
		}
	}
	data, err := h.service.GetRadar(tradeDate, days, sectors)
	if err != nil {
		log.Printf("[relative-rotation] error: %v", err)
		c.JSON(http.StatusInternalServerError, dto.APIResponse{Code: 500, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, dto.APIResponse{Code: 200, Message: "OK", Data: data})
}

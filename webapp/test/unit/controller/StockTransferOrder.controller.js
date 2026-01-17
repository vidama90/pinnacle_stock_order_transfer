/*global QUnit*/

sap.ui.define([
	"com/atg/ptp/stocktransorder/controller/StockTransferOrder.controller"
], function (Controller) {
	"use strict";

	QUnit.module("StockTransferOrder Controller");

	QUnit.test("I should test the StockTransferOrder controller", function (assert) {
		var oAppController = new Controller();
		oAppController.onInit();
		assert.ok(oAppController);
	});

});

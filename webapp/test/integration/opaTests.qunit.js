/* global QUnit */
QUnit.config.autostart = false;

sap.ui.require(["com/atg/ptp/stocktransorder/test/integration/AllJourneys"
], function () {
	QUnit.start();
});
